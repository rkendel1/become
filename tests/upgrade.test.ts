/**
 * A phone upgraded from 1.0: its FeltDB folder and its backup, as 1.0 wrote them (tests/fixtures/README.md), opened by
 * this version's Store. Nothing is lost, its recordings stay owned (so the open-time sweep in native/lib/db.ts keeps
 * them), what is new works beside it, and both survive a restart.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openState } from "../shared/feltdb-state.js";
import { Store, type Archive } from "../shared/store.js";

const fixtures = join(import.meta.dirname, "fixtures");
let ids = 0;
const id = () => `new-${++ids}`;

test("a 1.0 phone's data opens in this version whole, and keeps its recordings", async () => {
  const folder = join(mkdtempSync(join(tmpdir(), "become-upgrade-")), "become");
  cpSync(join(fixtures, "data-1.0"), folder, { recursive: true });
  const open = async () => Store.open(await openState(folder, () => rmSync(folder, { recursive: true, force: true })), { id });
  try {
    const store = await open();
    const count = (k: Parameters<typeof store.list>[0]) => store.list(k).length;
    assert.deepEqual(["identity", "script", "version", "take", "session", "playlist", "play", "routine", "reflection"].map((k) => count(k as never)), [1, 1, 1, 1, 1, 1, 1, 1, 1]);
    assert.equal(store.list("script")[0]!.body, "I breathe in, and out.");
    assert.equal(store.list("version").length, 1, "the earlier text is still there");
    assert.equal(store.list("session")[0]!.favorite, true);
    assert.equal(store.setting("focus"), store.list("identity")[0]!.id);
    assert.deepEqual([...store.files()].sort(), ["mix-a.wav", "take-a.wav"], "1.0's recordings are still owned");
    assert.equal(count("practice"), 0); assert.equal(count("voice"), 0);

    const identity = store.list("identity")[0]!, script = store.list("script")[0]!;
    const practice = await store.add("practice", { exercise: "confidence", title: "P", identityId: identity.id, scriptId: script.id, seconds: 30, file: "practice-a.wav", spoken: 20, pace: 120, peaks: [] });
    await store.add("reflection", { identityId: identity.id, sessionId: null, practiceId: practice.id, answers: { where: "mirror" } });
    await store.add("voice", { file: null, model: "a.voice", frames: 1, agreed: 1, statement: "s" });

    const again = await open();
    assert.equal(again.list("practice").length, 1);
    assert.equal(again.list("reflection").length, 2);
    assert.deepEqual([...again.files()].sort(), ["a.voice", "mix-a.wav", "practice-a.wav", "take-a.wav"]);
  } finally { rmSync(join(folder, ".."), { recursive: true, force: true }); }
});

test("a backup made by 1.0 is accepted, and one made now still has the shape 1.0 reads", async () => {
  const folder = join(mkdtempSync(join(tmpdir(), "become-upgrade-")), "become");
  try {
    const store = await Store.open(await openState(folder, () => rmSync(folder, { recursive: true, force: true })), { id });
    const old = JSON.parse(readFileSync(join(fixtures, "backup-1.0.json"), "utf8")) as Archive;
    assert.equal(await store.merge(old), old.docs.length);
    assert.equal(store.list("script")[0]!.body, "I breathe in, and out.");
    // What 1.0's merge requires: this format, and only the kinds it knows to carry words.
    const now = store.archive(["identity", "script", "version", "reflection"]);
    assert.equal(now.format, old.format);
    assert.ok(now.docs.every((d) => ["identity", "script", "version", "reflection"].includes(d.kind)));
  } finally { rmSync(join(folder, ".."), { recursive: true, force: true }); }
});
