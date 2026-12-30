/** The account contract over real HTTP, as the phone uses it. Run with `npm test`. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { createTestApp } from "@feltdb/feltkit/testing";
import { api } from "../feltkit/_generated/api.js";
import { app } from "../feltkit/app.js";

const person = (key: string) => ({ id: `acct_${createHash("sha256").update(key).digest("hex")}`, type: "user" as const, roles: ["person"] });
const newKey = () => randomBytes(32).toString("base64url");

test("a backup is saved, read back whole, and survives a restart", async () => {
  const t = await createTestApp();
  try {
    const me = person(newKey());
    await t.as(me).mutation(api.account.create, {});
    const ciphertext = randomBytes(60_000).toString("base64");
    const saved = await t.as(me).mutation(api.backup.save, { base: 0, ciphertext });
    assert.equal(saved.revision, 1);
    await t.restart();
    assert.equal((await t.as(me).query(api.backup.load, {})).ciphertext, ciphertext);
  } finally { await t.close(); }
});

test("deleting the account erases every application record it owned, and nobody else's", async () => {
  const t = await createTestApp();
  try {
    const me = person(newKey()), other = person(newKey());
    for (const p of [me, other]) {
      await t.as(p).mutation(api.account.create, {});
      await t.as(p).mutation(api.backup.save, { base: 0, ciphertext: `cipher-of-${p.id}` });
    }
    await t.as(me).mutation(api.account.remove, {});
    const db = t.runtime.instance.handle("test");
    for (const name of ["accounts", "backup_parts"]) {
      const left = await db.collection<{ owner: string }>(name).find({});
      assert.deepEqual(left.map((r) => r.owner), [other.id], `${name} keeps only the other person's record`);
    }
    assert.deepEqual(await t.as(me).query(api.account.status, {}), { exists: false });
    await assert.rejects(t.as(me).query(api.backup.load, {}), { code: "NOT_FOUND" });
    await assert.rejects(t.as(me).mutation(api.backup.save, { base: 0, ciphertext: "x" }), { code: "NOT_FOUND" });
    await t.as(me).mutation(api.account.remove, {}); // a retry is not an error
    assert.equal((await t.as(other).query(api.backup.load, {})).ciphertext, `cipher-of-${other.id}`);
  } finally { await t.close(); }
});

test("a newer backup is never overwritten unseen", async () => {
  const t = await createTestApp();
  try {
    const me = person(newKey());
    await t.as(me).mutation(api.account.create, {});
    await t.as(me).mutation(api.backup.save, { base: 0, ciphertext: "one" });
    await assert.rejects(t.as(me).mutation(api.backup.save, { base: 0, ciphertext: "two" }), { code: "FAILED_PRECONDITION" });
    assert.equal((await t.as(me).query(api.backup.load, {})).ciphertext, "one");
  } finally { await t.close(); }
});

test("people without an account key reach nothing", async () => {
  const t = await createTestApp();
  try {
    await assert.rejects(t.query(api.backup.load, {}), { code: "UNAUTHORIZED" });
    await assert.rejects(t.mutation(api.account.create, {}), { code: "UNAUTHORIZED" });
  } finally { await t.close(); }
});

test("the header is turned into a digest; malformed keys are nobody", async () => {
  const authenticate = app.options.auth!.authenticate!;
  const request = (key?: string) => ({ method: "POST", path: "/", headers: { "x-become-account-key": key } });
  const key = newKey();
  const principal = await authenticate(request(key));
  assert.equal(principal!.id, person(key).id);
  assert.ok(!JSON.stringify(principal).includes(key), "the key itself is never in the principal");
  for (const bad of [undefined, "", "short", `${key}x`, key.replace(/^./, "!")]) assert.equal(await authenticate(request(bad)), null);
});

test("deleting the account also takes the records and recordings the host kept for that key, and nobody else's", async () => {
  const t = await createTestApp();
  try {
    const me = person(newKey()), other = person(newKey());
    for (const p of [me, other]) {
      await t.as(p).mutation(api.account.create, {});
      await t.as(p).mutation(api.store.commit, { operations: [{ collection: "identity", id: "i", value: JSON.stringify({ id: "i", name: p.id }) }] });
      await t.as(p).mutation(api.audio.write, { name: "take.wav", index: 0, count: 1, data: "AAAA" });
    }
    await t.as(me).mutation(api.account.remove, {});
    assert.deepEqual(await t.as(me).query(api.store.all, { collection: "identity" }), [], "no record is left behind");
    assert.deepEqual(await t.as(me).query(api.audio.list, {}), [], "no recording is left behind");
    const left = await t.runtime.instance.handle("test").collection<{ owner: string }>("records").find({});
    assert.deepEqual(left.map((r) => r.owner), [other.id], "records keeps only the other person's");
    assert.equal((await t.as(other).query(api.audio.list, {})).length, 1, "the other person's recording is untouched");
    // Idempotent: asked again after a lost answer, it still succeeds.
    assert.deepEqual(await t.as(me).mutation(api.account.remove, {}), { deleted: true });
  } finally { await t.close(); }
});
