/**
 * expo-file-system's File and Directory, for a Chrome extension page.
 *
 * On the phone, BECOME keeps FeltDB's own files (journal, snapshots) and its audio in the app's Documents folder, through
 * expo-file-system, whose calls are synchronous. A browser has no synchronous durable storage in a page, so here the
 * folder is held in memory and written to IndexedDB (the extension's own origin) by `flush()`, in one IndexedDB
 * transaction with strict durability. The store waits for that flush after every FeltDB commit (feltdb-state.ts), so a
 * screen still shows a change only once it is on disk.
 *
 * This is the disk under FeltDB, not a second database: FeltDB's journal, snapshots, transactions and recovery are
 * FeltDB's own, exactly as on the phone (shared/feltdb-fs.ts is unchanged). Only one page may hold the folder at a time
 * (`claim`), since two in-memory copies would overwrite each other.
 */
const DB = "become-files";
const STORE = "files";
const ROOT = "/become";
const DOCUMENT = `${ROOT}/Documents`;
const CACHE = `${ROOT}/Caches`; // not written to IndexedDB: a cache, as on the phone

type Entry = { kind: "file"; data: Uint8Array; size: number; mtime: number } | { kind: "dir"; mtime: number };
const tree = new Map<string, Entry>([[ROOT, { kind: "dir", mtime: 0 }], [DOCUMENT, { kind: "dir", mtime: 0 }], [CACHE, { kind: "dir", mtime: 0 }]]);
const dirty = new Set<string>();
let database: IDBDatabase | null = null;
let held = false;
let freeBytes = 1e9;

const failure = (code: string, path: string) => Object.assign(new Error(`${code}: ${path}`), { code });
const norm = (path: string) => { const out: string[] = []; for (const p of path.split("/")) { if (p === "..") out.pop(); else if (p && p !== ".") out.push(p); } return `/${out.join("/")}`; };
const toPath = (uri: string) => norm(decodeURIComponent(uri.replace(/^file:\/\//, "")));
const toUri = (path: string, dir = false) => `file://${path.split("/").map(encodeURIComponent).join("/")}${dir ? "/" : ""}`;
const parentOf = (path: string) => path.slice(0, path.lastIndexOf("/")) || "/";
const persisted = (path: string) => path === DOCUMENT || path.startsWith(`${DOCUMENT}/`);
const changeListeners = new Set<(path: string) => void>();
const touch = (path: string) => { if (persisted(path)) { dirty.add(path); for (const l of changeListeners) l(path); } };
const children = (path: string) => [...tree.keys()].filter((k) => k !== path && parentOf(k) === path);
const descendants = (path: string) => [...tree.keys()].filter((k) => k === path || k.startsWith(`${path}/`));
function put(path: string, entry: Entry) { if (tree.get(parentOf(path))?.kind !== "dir") throw failure("ENOENT", parentOf(path)); tree.set(path, entry); touch(path); }
function drop(path: string) { for (const k of descendants(path)) { tree.delete(k); touch(k); } }
function fileAt(path: string) { const e = tree.get(path); if (e?.kind !== "file") throw failure("ENOENT", path); return e; }
const copyOf = (e: Entry & { kind: "file" }) => e.data.slice(0, e.size);
function writeAt(e: Entry & { kind: "file" }, at: number, bytes: Uint8Array) {
  const end = at + bytes.length;
  if (end > e.data.length) { const grown = new Uint8Array(Math.max(end, e.data.length * 2, 1024)); grown.set(e.data.subarray(0, e.size)); e.data = grown; }
  e.data.set(bytes, at); e.size = Math.max(e.size, end); e.mtime = Date.now();
}
const bytesOf = (data: string | Uint8Array) => (typeof data === "string" ? new TextEncoder().encode(data) : data);
const resolveArgs = (parts: Array<string | { uri: string }>) => norm(parts.map((p) => (typeof p === "string" ? (p.startsWith("file://") ? toPath(p) : p) : toPath(p.uri))).join("/"));

const request = <T,>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

/**
 * Take the folder for this page, or learn that another page of the extension has it. Held until the page closes.
 * Web Locks are released by the browser when a page goes away, however it goes.
 */
export function claim(): Promise<boolean> {
  return new Promise((resolve) => {
    void navigator.locks.request("become-files", { ifAvailable: true }, (lock) => {
      if (!lock) { resolve(false); return undefined; }
      held = true; resolve(true);
      return new Promise(() => undefined);
    });
  });
}

/** Read the folder from IndexedDB into memory, before anything opens it. */
export async function load() {
  const open = indexedDB.open(DB, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE);
  database = await request(open);
  const tx = database.transaction(STORE, "readonly"), store = tx.objectStore(STORE);
  const [keys, values] = await Promise.all([request(store.getAllKeys()), request(store.getAll())]);
  const found = keys.map((k, i) => [String(k), values[i] as { dir?: true; data?: Uint8Array; mtime: number }] as const).sort(([a], [b]) => a.length - b.length);
  for (const [path, v] of found) tree.set(path, v.dir ? { kind: "dir", mtime: v.mtime } : { kind: "file", data: v.data!, size: v.data!.length, mtime: v.mtime });
  try { const e = await navigator.storage.estimate(); freeBytes = Math.max(0, (e.quota ?? 1e9) - (e.usage ?? 0)); } catch { /* keep the default */ }
}

let flushing: Promise<void> = Promise.resolve();
/** Write every changed file to IndexedDB, in one transaction, and resolve once it has committed. */
export function flush(): Promise<void> {
  const run = flushing.then(async () => {
    if (!dirty.size) return;
    if (!held || !database) throw new Error("BECOME is open in another window of this browser, so nothing here can be saved.");
    const paths = [...dirty]; dirty.clear();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = database!.transaction(STORE, "readwrite", { durability: "strict" }), store = tx.objectStore(STORE);
        for (const path of paths) { const e = tree.get(path); if (!e) store.delete(path); else store.put(e.kind === "dir" ? { dir: true, mtime: e.mtime } : { data: copyOf(e), mtime: e.mtime }, path); }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("The browser refused to save."));
        tx.onabort = () => reject(tx.error ?? new Error("The browser refused to save."));
      });
    } catch (error) { for (const p of paths) dirty.add(p); throw error; }
  });
  flushing = run.catch(() => undefined);
  return run;
}
/** Writes that no FeltDB commit follows (a recording under way) still reach the disk soon. */
let soon: ReturnType<typeof setTimeout> | undefined;
export function flushSoon() { clearTimeout(soon); soon = setTimeout(() => void flush().catch(() => undefined), 500); }

/**
 * For a runtime that keeps files somewhere else than IndexedDB (the `.app` frontend: its host, runtime/app/): what
 * changed under `prefix` since it last asked, each with its bytes, or null when it was deleted; and a way to hear of a
 * change as it happens. Taken changes are no longer pending here.
 */
export function takeChanges(prefix: string): Array<{ name: string; bytes: Uint8Array | null }> {
  const root = `${DOCUMENT}/${prefix}/`, out: Array<{ name: string; bytes: Uint8Array | null }> = [];
  for (const path of [...dirty]) {
    if (!path.startsWith(root)) continue;
    dirty.delete(path);
    const e = tree.get(path);
    out.push({ name: path.slice(root.length), bytes: e?.kind === "file" ? copyOf(e) : null });
  }
  return out;
}
export function onFileChange(listener: (path: string) => void) { changeListeners.add(listener); return () => void changeListeners.delete(listener); }
/** Put a file kept elsewhere into the folder, as already saved (not a change to send back). */
export function preload(prefix: string, name: string, bytes: Uint8Array) {
  const folder = `${DOCUMENT}/${prefix}`;
  if (!tree.has(folder)) tree.set(folder, { kind: "dir", mtime: Date.now() });
  tree.set(`${folder}/${name}`, { kind: "file", data: bytes, size: bytes.length, mtime: Date.now() });
}

/** The bytes of a file, for the browser's own media and download APIs. */
export function readBytes(uri: string) { return copyOf(fileAt(toPath(uri))); }
export function writeBytes(uri: string, bytes: Uint8Array) { const path = toPath(uri); put(path, { kind: "file", data: bytes.slice(), size: bytes.length, mtime: Date.now() }); }

export enum FileMode { ReadOnly = "r", ReadWrite = "rw" }

export class FileHandle {
  offset: number | null = 0;
  #path: string; #open = true;
  constructor(path: string) { this.#path = path; }
  get size() { return this.#open ? fileAt(this.#path).size : null; }
  readBytesSync(length: number) {
    const e = fileAt(this.#path), at = this.offset ?? 0, out = e.data.slice(at, Math.min(at + length, e.size));
    this.offset = at + out.length; return out;
  }
  writeBytesSync(bytes: Uint8Array) {
    const e = fileAt(this.#path), at = this.offset ?? 0;
    writeAt(e, at, bytes); touch(this.#path); this.offset = at + bytes.length;
  }
  close() { this.#open = false; }
}

export class File {
  #path: string;
  constructor(...parts: Array<string | { uri: string }>) { this.#path = resolveArgs(parts); }
  get uri() { return toUri(this.#path); }
  get name() { return this.#path.split("/").pop() ?? ""; }
  get extension() { const n = this.name, i = n.lastIndexOf("."); return i > 0 ? n.slice(i) : ""; }
  get parentDirectory() { return new Directory(parentOf(this.#path)); }
  get exists() { return tree.get(this.#path)?.kind === "file"; }
  get size() { const e = tree.get(this.#path); return e?.kind === "file" ? e.size : 0; }
  get modificationTime() { return tree.get(this.#path)?.mtime ?? null; }
  info() { const e = tree.get(this.#path); return { exists: Boolean(e), uri: this.uri, size: e?.kind === "file" ? e.size : 0, modificationTime: e?.mtime }; }
  create(options: { overwrite?: boolean; intermediates?: boolean } = {}) {
    if (tree.has(this.#path) && !options.overwrite) throw failure("EEXIST", this.#path);
    if (options.intermediates) new Directory(parentOf(this.#path)).create({ intermediates: true, idempotent: true });
    put(this.#path, { kind: "file", data: new Uint8Array(0), size: 0, mtime: Date.now() });
  }
  delete() { if (!this.exists) throw failure("ENOENT", this.#path); drop(this.#path); }
  open(_mode?: FileMode) { fileAt(this.#path); return new FileHandle(this.#path); }
  bytesSync() { return copyOf(fileAt(this.#path)); }
  async bytes() { return this.bytesSync(); }
  textSync() { return new TextDecoder().decode(this.bytesSync()); }
  async text() { return this.textSync(); }
  write(data: string | Uint8Array) { this.writeSync(data); }
  writeSync(data: string | Uint8Array) {
    const b = bytesOf(data);
    if (!this.exists) this.create();
    const e = fileAt(this.#path); e.data = b.slice(); e.size = b.length; e.mtime = Date.now(); touch(this.#path);
  }
  #target(to: File | Directory) { return to instanceof Directory ? `${toPath(to.uri)}/${this.name}` : toPath(to.uri); }
  copySync(to: File | Directory, options: { overwrite?: boolean } = {}) {
    const target = this.#target(to), e = fileAt(this.#path);
    if (tree.has(target) && !options.overwrite) throw failure("EEXIST", target);
    put(target, { kind: "file", data: copyOf(e), size: e.size, mtime: Date.now() });
  }
  async copy(to: File | Directory, options: { overwrite?: boolean } = {}) { this.copySync(to, options); }
  moveSync(to: File | Directory, options: { overwrite?: boolean } = {}) {
    const target = this.#target(to), e = fileAt(this.#path);
    if (tree.has(target) && !options.overwrite) throw failure("EEXIST", target);
    drop(this.#path); put(target, e); this.#path = target;
  }
  move(to: File | Directory, options: { overwrite?: boolean } = {}) { this.moveSync(to, options); }
}

export class Directory {
  #path: string;
  constructor(...parts: Array<string | { uri: string }>) { this.#path = resolveArgs(parts); }
  get uri() { return toUri(this.#path, true); }
  get name() { return this.#path.split("/").pop() ?? ""; }
  get parentDirectory() { return new Directory(parentOf(this.#path)); }
  get exists() { return tree.get(this.#path)?.kind === "dir"; }
  create(options: { intermediates?: boolean; idempotent?: boolean; overwrite?: boolean } = {}) {
    if (this.exists) { if (options.idempotent) return; if (!options.overwrite) throw failure("EEXIST", this.#path); }
    if (tree.get(this.#path)?.kind === "file") throw failure("EEXIST", this.#path);
    if (options.intermediates && !tree.has(parentOf(this.#path))) new Directory(parentOf(this.#path)).create({ intermediates: true, idempotent: true });
    put(this.#path, { kind: "dir", mtime: Date.now() });
  }
  delete() { if (!this.exists) throw failure("ENOENT", this.#path); drop(this.#path); }
  list(): Array<File | Directory> {
    if (!this.exists) throw failure("ENOENT", this.#path);
    return children(this.#path).sort().map((k) => (tree.get(k)!.kind === "dir" ? new Directory(k) : new File(k)));
  }
  moveSync(to: Directory) {
    const target = toPath(to.uri);
    if (tree.has(target)) throw failure("EEXIST", target);
    const moved = descendants(this.#path).sort((a, b) => a.length - b.length).map((k) => [k, tree.get(k)!] as const);
    drop(this.#path);
    for (const [k, e] of moved) put(target + k.slice(this.#path.length), e);
    this.#path = target;
  }
}

export const Paths = {
  get document() { return new Directory(DOCUMENT); },
  get cache() { return new Directory(CACHE); },
  get availableDiskSpace() { return freeBytes; },
  get totalDiskSpace() { return freeBytes; },
};
