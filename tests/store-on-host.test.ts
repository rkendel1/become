/**
 * The store's records kept by the application's host (feltkit/store.ts), as an AppBoundry `.app` keeps them: over real
 * functions, with the same `Store` (shared/store.ts) the phone uses on its own FeltDB.
 */
import "./hosted.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { createTestApp } from "@feltdb/feltkit/testing";
import { api } from "../feltkit/_generated/api.js";
import { Store, type State } from "../shared/store.js";

const person = (id: string) => ({ id, type: "user" as const, roles: ["person"] });
let ids = 0;
const id = () => `id-${++ids}`;

/** The State a `.app` frontend uses (extension/runtime/artifact-state.ts), over a test app instead of /api. */
function stateOver(t: Awaited<ReturnType<typeof createTestApp>>, who: ReturnType<typeof person>): State {
  const as = t.as(who);
  return {
    all: async (collection) => (await as.query(api.store.all, { collection })).map((v) => JSON.parse(v) as Record<string, unknown>),
    commit: async (operations) => { await as.mutation(api.store.commit, { operations: operations.map((o) => ({ collection: o.collection, id: o.id, ...(o.value ? { value: JSON.stringify(o.value) } : {}) })) }); },
    compact: async () => {},
    destroy: async () => { await as.mutation(api.store.erase, {}); },
  };
}

test("the phone's Store, unchanged, over the host's records: add, rewrite, delete with what depends on it, erase", async () => {
  const t = await createTestApp();
  try {
    const store = await Store.open(stateOver(t, person("ada")), { id });
    const identity = await store.add("identity", { name: "The calm leader", description: "", traits: [], behaviors: "", challenges: "", beliefs: "", feelings: "", situations: "", motivations: "", language: "" });
    const script = await store.add("script", { identityId: identity.id, title: "Morning", body: "I breathe in.", mode: "affirm", minutes: 3, context: "", drafts: 1 } as never);
    await store.rewrite(script.id, "I breathe in, and out.");
    await store.set("focus", identity.id);
    // Opened again, as a reloaded page would: everything committed is there.
    const again = await Store.open(stateOver(t, person("ada")), { id });
    assert.equal(again.get("identity", identity.id)?.name, "The calm leader");
    assert.equal(again.get("script", script.id)?.body, "I breathe in, and out.");
    assert.equal(again.list("version").length, 1, "the rewrite kept the earlier text");
    assert.equal(again.setting("focus"), identity.id);
    await again.remove("identity", identity.id, { withContents: true });
    const after = await Store.open(stateOver(t, person("ada")), { id });
    assert.equal(after.list("identity").length, 0);
    assert.equal(after.list("script").length, 0);
    assert.equal(after.list("version").length, 0);
    await after.erase();
    assert.deepEqual(await t.as(person("ada")).query(api.store.all, { collection: "setting" }), []);
  } finally { await t.close(); }
});

test("a commit is all or nothing, and only BECOME's collections can be written", async () => {
  const t = await createTestApp();
  try {
    const as = t.as(person("ada"));
    await assert.rejects(as.mutation(api.store.commit, { operations: [
      { collection: "identity", id: "a", value: JSON.stringify({ id: "a" }) },
      { collection: "accounts", id: "b", value: "{}" },
    ] }), { code: "INVALID_ARGUMENT" });
    assert.deepEqual(await as.query(api.store.all, { collection: "identity" }), [], "the first operation was not kept");
    await assert.rejects(as.mutation(api.store.commit, { operations: [{ collection: "identity", id: "a", value: "not json" }] }), { code: "INVALID_ARGUMENT" });
    await assert.rejects(as.query(api.store.all, { collection: "backup_parts" }), { code: "INVALID_ARGUMENT" });
  } finally { await t.close(); }
});

test("two people on one host never see or change each other's records; nobody signed in gets nothing", async () => {
  const t = await createTestApp();
  try {
    await t.as(person("ada")).mutation(api.store.commit, { operations: [{ collection: "identity", id: "same-id", value: JSON.stringify({ id: "same-id", name: "Ada's" }) }] });
    await t.as(person("bo")).mutation(api.store.commit, { operations: [{ collection: "identity", id: "same-id", value: JSON.stringify({ id: "same-id", name: "Bo's" }) }] });
    assert.deepEqual((await t.as(person("ada")).query(api.store.all, { collection: "identity" })).map((v) => JSON.parse(v).name), ["Ada's"]);
    await t.as(person("bo")).mutation(api.store.erase, {});
    assert.equal((await t.as(person("ada")).query(api.store.all, { collection: "identity" })).length, 1, "Bo's erase left Ada's");
    await assert.rejects(t.query(api.store.all, { collection: "identity" }), { code: "UNAUTHORIZED" });
  } finally { await t.close(); }
});

test("the host keeps every kind the phone's Store has, so the two cannot drift apart", async () => {
  const { KINDS } = await import("../shared/model.js");
  const t = await createTestApp();
  try {
    const as = t.as(person("ada"));
    for (const kind of [...KINDS, "setting"]) {
      await as.mutation(api.store.commit, { operations: [{ collection: kind, id: `${kind}-1`, value: JSON.stringify({ id: `${kind}-1` }) }] });
      assert.equal((await as.query(api.store.all, { collection: kind })).length, 1, `${kind} is kept`);
    }
  } finally { await t.close(); }
});

test("deleting the account also takes the records and recordings the host kept for that key, and nobody else's", async () => {
  const t = await createTestApp();
  try {
    const keyed = () => ({ id: `acct_${createHash("sha256").update(randomBytes(32).toString("base64url")).digest("hex")}`, type: "user" as const, roles: ["person"] });
    const me = keyed(), other = keyed();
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
