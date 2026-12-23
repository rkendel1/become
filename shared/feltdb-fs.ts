/**
 * The part of Node's `fs` that FeltDB's file runtime (@feltdb/core/file-db) uses, over expo-file-system. With it, the
 * phone runs FeltDB itself: the same journal, snapshots, transactions and recovery as a server.
 *
 * What differs from Node: iOS gives JavaScript no fsync, so a commit survives the app being killed (the bytes are with
 * the system) but the last one may be lost if the phone itself loses power. FeltDB's journal then recovers to the
 * commit before it.
 */
export interface ExpoHandle { offset: number | null; readonly size: number | null; readBytesSync(n: number): Uint8Array; writeBytesSync(b: Uint8Array): void; close(): void }
export interface ExpoFile { readonly uri: string; readonly exists: boolean; readonly size: number; create(o?: { overwrite?: boolean }): void; delete(): void; open(mode?: never): ExpoHandle; bytesSync(): Uint8Array; writeSync(b: Uint8Array): void; moveSync(to: never, o?: { overwrite?: boolean }): void; copySync(to: never, o?: { overwrite?: boolean }): void; info(): { modificationTime?: number } }
export interface ExpoDirectory { readonly uri: string; readonly exists: boolean; create(o?: { intermediates?: boolean; idempotent?: boolean }): void; list(): Array<{ uri: string }>; delete(): void }
export interface Expo { File: new (uri: string) => ExpoFile; Directory: new (uri: string) => ExpoDirectory; modes: { read: unknown; readWrite: unknown } }

type Opened = { path: string; handle: ExpoHandle | null; at: number };
const ASIDE = ".replaced";
/** Expo's native side recognizes bytes by their constructor's name and stops the app at a Buffer, so: always a plain copy. */
const plain = (from: Uint8Array, offset = 0, length = from.length - offset) => { const out = new Uint8Array(length); out.set(from.subarray(offset, offset + length)); return out; };
const failure = (code: string, path: string) => Object.assign(new Error(`${code}: ${path}`), { code });
export const toUri = (path: string) => `file://${path.split("/").map(encodeURIComponent).join("/")}`;
export const toPath = (uri: string) => decodeURIComponent(uri.replace(/^file:\/\//, "")).replace(/\/$/, "");

export function createFs({ File, Directory, modes }: Expo) {
  const opened = new Map<number, Opened>();
  let next = 100;
  const file = (path: string) => new File(toUri(path)), folder = (path: string) => new Directory(toUri(path));
  const isFolder = (path: string) => folder(path).exists && !file(path).exists;
  const existing = (path: string) => { const f = file(path); if (!f.exists) throw failure("ENOENT", path); return f; };
  const held = (fd: number) => { const o = opened.get(fd); if (!o) throw failure("EBADF", String(fd)); return o; };
  const live = (fd: number) => { const o = held(fd); if (!o.handle) throw failure("EISDIR", o.path); return o as Opened & { handle: ExpoHandle }; };
  const bytesOf = (data: string | Uint8Array) => (typeof data === "string" ? new TextEncoder().encode(data) : plain(data));

  const fs = {
    existsSync: (path: string) => file(path).exists || folder(path).exists,
    realpathSync: (path: string) => path,
    mkdirSync(path: string) { folder(path).create({ intermediates: true, idempotent: true }); },
    readdirSync(path: string) { if (!folder(path).exists) throw failure("ENOENT", path); return folder(path).list().map((e) => toPath(e.uri).split("/").pop()!); },
    openSync(path: string, flags: string): number {
      const fd = next++;
      if (flags === "r" && isFolder(path)) { opened.set(fd, { path, handle: null, at: 0 }); return fd; } // opened only to be fsynced
      if (flags === "wx" && fs.existsSync(path)) throw failure("EEXIST", path);
      if (flags === "w" || flags === "wx") file(path).create({ overwrite: true });
      else if (flags !== "r" && flags !== "r+") throw failure("EINVAL", flags);
      opened.set(fd, { path, handle: existing(path).open((flags === "r" ? modes.read : modes.readWrite) as never), at: 0 });
      return fd;
    },
    closeSync(fd: number) { held(fd).handle?.close(); opened.delete(fd); },
    fsyncSync(fd: number) { held(fd); },
    fdatasyncSync(fd: number) { held(fd); },
    fstatSync: (fd: number) => ({ size: live(fd).handle.size ?? 0 }),
    statSync(path: string) { if (isFolder(path)) return { size: 0, mtimeMs: Date.now() }; const f = existing(path); return { size: f.size, mtimeMs: f.info().modificationTime ?? Date.now() }; },
    readSync(fd: number, into: Uint8Array, offset: number, length: number, position: number | null) {
      const o = live(fd), from = position ?? o.at, size = o.handle.size ?? 0;
      const want = Math.min(length, Math.max(0, size - from));
      if (!want) return 0;
      o.handle.offset = from;
      const got = o.handle.readBytesSync(want);
      into.set(got, offset);
      if (position === null || position === undefined) o.at = from + got.length;
      return got.length;
    },
    writeSync(fd: number, from: Uint8Array, offset = 0, length = from.length - offset, position: number | null = null) {
      const o = live(fd), at = position ?? o.at;
      o.handle.offset = at;
      o.handle.writeBytesSync(plain(from, offset, length));
      if (position === null) o.at = at + length;
      return length;
    },
    ftruncateSync(fd: number, length: number) {
      const o = live(fd);
      if ((o.handle.size ?? 0) === length) return;
      const kept = new Uint8Array(length);
      fs.readSync(fd, kept, 0, length, 0);
      o.handle.close();
      file(o.path).writeSync(kept);
      o.handle = file(o.path).open(modes.readWrite as never);
    },
    readFileSync(target: string | number, encoding?: unknown): Uint8Array | string {
      let bytes: Uint8Array;
      if (typeof target === "number") { bytes = new Uint8Array(fs.fstatSync(target).size); fs.readSync(target, bytes, 0, bytes.length, 0); }
      else bytes = existing(target).bytesSync();
      return encoding ? new TextDecoder().decode(bytes) : bytes;
    },
    writeFileSync(target: string | number, data: string | Uint8Array) {
      if (typeof target === "number") fs.writeSync(target, bytesOf(data), 0, bytesOf(data).length, 0);
      else { const f = file(target); if (!f.exists) f.create(); f.writeSync(bytesOf(data)); }
    },
    /**
     * iOS's "move, overwriting" deletes the old file before it moves the new one, so an app killed in between would have
     * neither. The old one steps aside first and goes only when the new one is in place; `settle` finishes or undoes
     * what a kill interrupted.
     */
    renameSync(from: string, to: string) {
      const source = existing(from), aside = `${to}${ASIDE}`;
      if (!file(to).exists) return source.moveSync(file(to) as never);
      if (file(aside).exists) file(aside).delete();
      file(to).moveSync(file(aside) as never);
      source.moveSync(file(to) as never);
      file(aside).delete();
    },
    /** Before the database opens: put back a file whose replacement never arrived. */
    settle(path: string) {
      if (!folder(path).exists) return;
      for (const name of fs.readdirSync(path)) {
        if (!name.endsWith(ASIDE)) continue;
        const aside = `${path}/${name}`, original = aside.slice(0, -ASIDE.length);
        if (file(original).exists) file(aside).delete(); else file(aside).moveSync(file(original) as never);
      }
    },
    copyFileSync(from: string, to: string) { existing(from).copySync(file(to) as never, { overwrite: true }); },
    /** iOS offers no hard links here. FeltDB copies instead when this refuses. */
    linkSync(_from: string, to: string) { throw failure("ENOTSUP", to); },
    unlinkSync(path: string) { existing(path).delete(); },
  };
  return fs;
}
