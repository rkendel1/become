/**
 * A server as it is deployed by default (BECOME_HOSTED_APP unset): only what BECOME 1.0 offered. The records and
 * recordings an AppBoundry `.app` keeps on its host (feltkit/store.ts, feltkit/audio.ts) are refused to every key, so a
 * stranger with a self-made key cannot store anything but an account and its bounded backup.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { createTestApp } from "@feltdb/feltkit/testing";
import { api } from "../feltkit/_generated/api.js";

delete process.env.BECOME_HOSTED_APP;
const person = (key: string) => ({ id: `acct_${createHash("sha256").update(key).digest("hex")}`, type: "user" as const, roles: ["person"] });
const someone = () => person(randomBytes(32).toString("base64url"));

test("on a public server, a key can keep no records and no recordings on the host", async () => {
  const t = await createTestApp();
  try {
    const me = t.as(someone());
    const refused = { code: "FORBIDDEN" };
    await assert.rejects(me.mutation(api.store.commit, { operations: [{ collection: "identity", id: "a", value: "{}" }] }), refused);
    await assert.rejects(me.query(api.store.all, { collection: "identity" }), refused);
    await assert.rejects(me.mutation(api.store.erase, {}), refused);
    await assert.rejects(me.mutation(api.audio.uploadLink, { name: "a.wav", size: 64 * 1024 * 1024 }), refused);
    await assert.rejects(me.mutation(api.audio.write, { name: "a.wav", index: 0, count: 1, data: "AAAA" }), refused);
    await assert.rejects(me.query(api.audio.list, {}), refused);
  } finally { await t.close(); }
});

test("on a public server, the account and its backup work as in 1.0, and deleting the account still succeeds", async () => {
  const t = await createTestApp();
  try {
    const who = someone(), me = t.as(who);
    await me.mutation(api.account.create, {});
    await me.mutation(api.backup.save, { base: 0, ciphertext: "cipher" });
    assert.equal((await me.query(api.backup.load, {})).ciphertext, "cipher");
    assert.deepEqual(await me.mutation(api.account.remove, {}), { deleted: true });
    assert.deepEqual(await me.query(api.account.status, {}), { exists: false });
  } finally { await t.close(); }
});
