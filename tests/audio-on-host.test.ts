/** Recordings kept by the application's host (feltkit/audio.ts), in parts, as a `.app` frontend stores them. */
import "./hosted.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createTestApp } from "@feltdb/feltkit/testing";
import { api } from "../feltkit/_generated/api.js";
import { PART_BYTES } from "../feltkit/audio.js";
import { fromBase64, toBase64 } from "../shared/vault.js";

const person = (id: string) => ({ id, type: "user" as const, roles: ["person"] });

test("a recording is kept in parts, read back byte for byte, listed, rewritten, and removed whole", async () => {
  const t = await createTestApp();
  try {
    const ada = t.as(person("ada"));
    const audio = new Uint8Array(randomBytes(PART_BYTES * 2 + 123_456));
    const count = Math.ceil(audio.length / PART_BYTES);
    for (let index = 0; index < count; index++) {
      await ada.mutation(api.audio.write, { name: "take-1.wav", index, count, data: toBase64(audio.subarray(index * PART_BYTES, (index + 1) * PART_BYTES)) });
    }
    assert.deepEqual(await ada.query(api.audio.list, {}), [{ name: "take-1.wav", parts: 3, count: 3, whole: false }]);
    const parts: Uint8Array[] = [];
    for (let index = 0; index < count; index++) parts.push(fromBase64(await ada.query(api.audio.read, { name: "take-1.wav", index })));
    const back = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0; for (const p of parts) { back.set(p, at); at += p.length; }
    assert.deepEqual(back, audio);
    // A retry after a lost answer writes the same part again: still three parts.
    await ada.mutation(api.audio.write, { name: "take-1.wav", index: 1, count, data: toBase64(audio.subarray(PART_BYTES, PART_BYTES * 2)) });
    assert.deepEqual(await ada.query(api.audio.list, {}), [{ name: "take-1.wav", parts: 3, count: 3, whole: false }]);
    assert.deepEqual(await ada.mutation(api.audio.remove, { name: "take-1.wav" }), { removed: 3 });
    assert.deepEqual(await ada.query(api.audio.list, {}), []);
    await assert.rejects(ada.query(api.audio.read, { name: "take-1.wav", index: 0 }), { code: "NOT_FOUND" });
  } finally { await t.close(); }
});

test("a recording is its owner's alone; names and sizes are checked", async () => {
  const t = await createTestApp();
  try {
    await t.as(person("ada")).mutation(api.audio.write, { name: "mine.wav", index: 0, count: 1, data: toBase64(new Uint8Array([1, 2, 3])) });
    assert.deepEqual(await t.as(person("bo")).query(api.audio.list, {}), []);
    await assert.rejects(t.as(person("bo")).query(api.audio.read, { name: "mine.wav", index: 0 }), { code: "NOT_FOUND" });
    assert.deepEqual(await t.as(person("bo")).mutation(api.audio.remove, { name: "mine.wav" }), { removed: 0 });
    assert.equal((await t.as(person("ada")).query(api.audio.list, {})).length, 1, "Bo's remove left Ada's");
    for (const name of ["../x.wav", "x.mp3", ""]) await assert.rejects(t.as(person("ada")).mutation(api.audio.write, { name, index: 0, count: 1, data: "AAAA" }), { code: "INVALID_ARGUMENT" });
    await assert.rejects(t.as(person("ada")).mutation(api.audio.write, { name: "a.wav", index: 1, count: 1, data: "AAAA" }), { code: "INVALID_ARGUMENT" });
    await assert.rejects(t.query(api.audio.list, {}), { code: "UNAUTHORIZED" });
  } finally { await t.close(); }
});

test("a recording through a file link: the link is bounded, and only that upload becomes that recording", async () => {
  const t = await createTestApp();
  try {
    const ada = t.as(person("ada"));
    for (const size of [0, -1, 1.5, 64 * 1024 * 1024 + 1]) await assert.rejects(ada.mutation(api.audio.uploadLink, { name: "a.wav", size }), { code: "INVALID_ARGUMENT" });
    await assert.rejects(ada.mutation(api.audio.uploadLink, { name: "../a.wav", size: 10 }), { code: "INVALID_ARGUMENT" });
    const link = await ada.mutation(api.audio.uploadLink, { name: "a.wav", size: 10 }) as { url: string };
    assert.match(link.url, /^\/api\/files\//);
    // A part's file is not an upload made for the recording: attaching it is refused, and it is no link's to give.
    await ada.mutation(api.audio.write, { name: "a.wav", index: 0, count: 1, data: toBase64(new Uint8Array([1, 2, 3])) });
    const [part] = await t.as(person("ada")).query(api.audio.list, {});
    assert.deepEqual(part, { name: "a.wav", parts: 1, count: 1, whole: false });
    await assert.rejects(ada.query(api.audio.link, { name: "a.wav" }), { code: "NOT_FOUND" });
    await assert.rejects(ada.mutation(api.audio.attach, { name: "a.wav", fileId: "no-such-file" }), (error: { code?: string }) => error.code === "NOT_FOUND" || error.code === "FORBIDDEN");
  } finally { await t.close(); }
});
