/**
 * FeltDB through the phone's file layer: the same @feltdb/core code, with its `fs`, `os`, `path` and `crypto` imports
 * resolved to native/feltdb/ exactly as native/host/babel.config.js does. Only expo-file-system itself is stood in for,
 * by a small version of its File, Directory and FileHandle over a real folder. The real one is exercised on the Simulator.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as disk from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const at = (path: string) => pathToFileURL(join(import.meta.dirname, "..", path)).href;
const calls = { moved: 0, opened: 0 };
/** Counts down to the file operation at which the app is "killed". */
let fuse = Infinity;
/** Expo stops the app at any bytes that are not exactly a Uint8Array. */
const native = (b: Uint8Array) => { assert.equal(b.constructor, Uint8Array, "a Buffer would crash the phone"); return b; };
const step = () => { if (--fuse < 0) throw new Error("killed"); };
class File {
  uri: string;
  constructor(uri: string) { this.uri = uri; }
  get #p() { return decodeURIComponent(this.uri.slice(7)); }
  get exists() { return disk.existsSync(this.#p) && disk.statSync(this.#p).isFile(); }
  get size() { return disk.statSync(this.#p).size; }
  create(o: { overwrite?: boolean } = {}) { if (this.exists && !o.overwrite) throw new Error("exists"); disk.writeFileSync(this.#p, ""); }
  delete() { step(); disk.unlinkSync(this.#p); }
  info() { return { modificationTime: disk.statSync(this.#p).mtimeMs }; }
  bytesSync() { return new Uint8Array(disk.readFileSync(this.#p)); }
  writeSync(b: Uint8Array) { step(); disk.writeFileSync(this.#p, native(b)); }
  moveSync(to: File, o: { overwrite?: boolean } = {}) { if (to.exists) { if (!o.overwrite) throw new Error("exists"); step(); disk.unlinkSync(to.#p); } step(); disk.renameSync(this.#p, to.#p); this.uri = to.uri; calls.moved++; }
  copySync(to: File) { step(); disk.copyFileSync(this.#p, to.#p); }
  open(mode: string) {
    const fd = disk.openSync(this.#p, mode === "r" ? "r" : "r+"); let offset = 0; calls.opened++;
    return {
      get offset() { return offset; }, set offset(v: number) { offset = v; },
      get size() { return disk.fstatSync(fd).size; },
      readBytesSync(k: number) { const b = new Uint8Array(k), got = disk.readSync(fd, b, 0, k, offset); offset += got; return b.slice(0, got); },
      writeBytesSync(b: Uint8Array) { step(); disk.writeSync(fd, native(b), 0, b.length, offset); offset += b.length; },
      close() { disk.closeSync(fd); },
    };
  }
}
class Directory {
  uri: string;
  constructor(uri: string) { this.uri = uri; }
  get #p() { return decodeURIComponent(this.uri.slice(7)); }
  get exists() { return disk.existsSync(this.#p) && disk.statSync(this.#p).isDirectory(); }
  create() { disk.mkdirSync(this.#p, { recursive: true }); }
  list() { return disk.readdirSync(this.#p).map((f) => ({ uri: `${this.uri}/${encodeURIComponent(f)}` })); }
  delete() { disk.rmSync(this.#p, { recursive: true }); }
}
(globalThis as Record<string, unknown>).__expo = { File, Directory, FileMode: { ReadOnly: "r", ReadWrite: "rw" } };
const provided = new Set(["fs", "path", "os", "crypto"]);
registerHooks({
  resolve(name, context, next) {
    if (name === "buffer") return next(at("node_modules/buffer/index.js"), context);
    if (name === "expo-file-system") return { url: "data:text/javascript,export const { File, Directory, FileMode } = globalThis.__expo;", format: "module", shortCircuit: true };
    // A separate copy of FeltDB (?phone), so the other tests keep Node's own file system.
    if (/@feltdb\/core\/dist\/.*\?phone/.test(context.parentURL ?? "")) {
      if (provided.has(name)) return next(at(`native/feltdb/${name}.ts`), context);
      const found = next(name, context); return /@feltdb\/core\/dist\//.test(found.url) ? { ...found, url: `${found.url}?phone` } : found;
    }
    return next(name, context);
  },
  load(url, context, next) {
    const loaded = next(url, context);
    if (!/@feltdb\/core\/dist\/.*\?phone/.test(url)) return loaded;
    return { ...loaded, source: `const Buffer = globalThis.__phoneBuffer;\n${typeof loaded.source === "string" ? loaded.source : new TextDecoder().decode(loaded.source as Uint8Array)}` };
  },
});
// The phone's Buffer, on Hermes: `subarray` ignores the subclass. Node's own would hide what that breaks.
const { Buffer: PhoneBuffer } = (await import(at("native/feltdb/buffer.ts"))) as { Buffer: typeof Buffer };
Object.defineProperty(PhoneBuffer, Symbol.species, { value: Uint8Array });
(globalThis as Record<string, unknown>).__phoneBuffer = PhoneBuffer;
const core = at("node_modules/@feltdb/core/dist/");
const { FileJsDb } = (await import(`${core}file-db.js?phone`)) as typeof import("@feltdb/core/file-db");
const { open } = (await import(`${core}db.js?phone`)) as typeof import("@feltdb/core/db");
const { settle } = (await import(at("native/feltdb/fs.ts"))) as { settle(path: string): void };
const folder = () => join(disk.mkdtempSync(join(tmpdir(), "become phone ")), "become");
const start = async (path: string) => { const file = new FileJsDb(path, { access: "exclusive", retainOperations: 0 }); return { file, db: await open(file as never) }; };
const put = (id: string, value: Record<string, unknown>) => ({ operations: [{ collection: "script", id, value: { id, ...value } }] }) as never;

test("commits through the phone's file layer survive the app being killed, and the owner lock it left behind", async () => {
  const path = folder(), first = await start(path);
  for (let i = 0; i < 50; i++) await first.db.transaction(put(`s${i}`, { body: `Línea ${i} — ok` }));
  assert.ok(calls.opened > 50, "it really went through expo-file-system's handles");
  // Never closed: the lock file and an un-compacted journal are what a force quit leaves. A copy, because this
  // process still holds the original.
  const killed = `${path}-killed`; disk.cpSync(path, killed, { recursive: true });
  const again = await start(killed);
  assert.equal(((await again.db.collection("script").get("s49")) as { body: string }).body, "Línea 49 — ok");
  assert.equal((await again.db.collection("script").all()).length, 50);
});

test("a write cut short by a crash is dropped, nothing before it is lost, and the next commit is sound", async () => {
  const path = folder(), first = await start(path);
  for (let i = 0; i < 5; i++) await first.db.transaction(put(`s${i}`, { body: "x".repeat(300) }));
  const killed = `${path}-torn`; disk.cpSync(path, killed, { recursive: true });
  const journal = join(killed, disk.readdirSync(killed).find((f) => f.endsWith(".journal"))!), bytes = disk.readFileSync(journal);
  // Half of a sixth record that never finished, so was never confirmed.
  const last = bytes.lastIndexOf("FJ", bytes.length - 2);
  disk.appendFileSync(journal, bytes.subarray(last, last + 200));
  const again = await start(killed);
  assert.equal((await again.db.collection("script").all()).length, 5);
  await again.db.transaction(put("after", { body: "sound" }));
  const copy = `${path}-after`; disk.cpSync(killed, copy, { recursive: true });
  assert.equal((await (await start(copy)).db.collection("script").all()).length, 6);
});

test("if a confirmed change is missing, FeltDB refuses and touches nothing: the app can then keep the files and start over", async () => {
  const path = folder(), first = await start(path);
  for (let i = 0; i < 5; i++) await first.db.transaction(put(`s${i}`, { body: "x" }));
  const killed = `${path}-lost`; disk.cpSync(path, killed, { recursive: true });
  const journal = join(killed, disk.readdirSync(killed).find((f) => f.endsWith(".journal"))!);
  disk.truncateSync(journal, disk.statSync(journal).size - 40);
  const before = disk.readFileSync(journal);
  await assert.rejects(start(killed), { code: "CORRUPT_DURABLE_JOURNAL" });
  assert.deepEqual(disk.readFileSync(journal), before);
});

test("compaction rewrites the files, and deleted words are gone from all of them", async () => {
  const path = folder(), { db, file } = await start(path);
  await db.transaction(put("a", { body: "WORDS-TO-DELETE" })); await db.transaction(put("b", { body: "kept" }));
  await db.transaction({ operations: [{ collection: "script", id: "a" }] } as never);
  const before = calls.moved; file.compact(); file.compact();
  assert.ok(calls.moved > before);
  assert.ok(!disk.readdirSync(path).some((f) => disk.readFileSync(join(path, f)).includes("WORDS-TO-DELETE")));
  await db.close();
  assert.equal((await (await start(path)).db.collection("script").all()).length, 1);
});

test("killed at any single file operation while compacting, nothing confirmed is lost", async () => {
  const path = folder(), first = await start(path);
  for (let i = 0; i < 4; i++) await first.db.transaction(put(`s${i}`, { body: `body ${i}` }));
  first.file.compact(); // so that there is a snapshot, and a backup, to replace
  await first.db.transaction(put("s4", { body: "body 4" }));
  await first.db.close();
  let survived = 0, finished = false;
  for (let at = 0; !finished && at < 80; at++) {
    const copy = `${path}-${at}`; disk.cpSync(path, copy, { recursive: true });
    const run = await start(copy);
    fuse = at;
    try { run.file.compact(); finished = true; } catch { /* killed */ }
    const left = `${copy}-left`; disk.cpSync(copy, left, { recursive: true }); // what is on disk at that moment
    fuse = Infinity;
    settle(left);
    const again = await start(left);
    assert.deepEqual((await again.db.collection<{ id: string }>("script").all()).map((s) => s.id).sort(), ["s0", "s1", "s2", "s3", "s4"], `killed at operation ${at}`);
    survived++;
  }
  assert.ok(finished && survived > 6, `${survived} moments tried`);
});
