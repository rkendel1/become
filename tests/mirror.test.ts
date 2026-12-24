/** Mirror Mode: what it offers to say, what it measures, and that it leaves nothing dangling. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listen, RATE, readWav, wavHeader } from "../shared/audio.js";
import { EXERCISES, pace, promise, steps, stepSeconds } from "../shared/mirror.js";
import { openState } from "../shared/feltdb-state.js";
import { Store } from "../shared/store.js";

const blank = { name: "Calm", description: "", traits: [] as string[], behaviors: "", challenges: "", beliefs: "", feelings: "", situations: "", motivations: "", language: "" };
const full = { ...blank, description: "I lead with calm", traits: ["Leadership"], behaviors: "ask one more question", challenges: "when I feel rushed, I slow down", motivations: "I want my team to feel safe" };
/** Bursts of tone, `on` seconds long with `off` seconds of faint room between them. */
const speech = async (times: number, on: number, off: number, room = 0.001) => {
  const each = Math.round((on + off) * RATE), pcm = new Int16Array(each * times);
  for (let i = 0; i < pcm.length; i++) pcm[i] = Math.sin(i / 20) * 32767 * (i % each < on * RATE ? 0.2 : room);
  const all = new Uint8Array(44 + pcm.length * 2); all.set(wavHeader(pcm.length)); all.set(new Uint8Array(pcm.buffer), 44);
  const source = { size: all.length, read: (o: number, l: number) => all.slice(o, o + l) };
  return (await listen(source, readWav(source))).spoken;
};

test("every exercise has something to say, with or without an identity, and never an empty step", () => {
  for (const e of EXERCISES) for (const who of [null, blank, full]) for (const about of ["", "the missed deadline."]) {
    const list = steps(e.id, who, null, about);
    assert.ok(list.length >= 5, `${e.id} has ${list.length} steps`);
    for (const s of list) { assert.ok(s.text.trim(), e.id); assert.doesNotMatch(s.text, /undefined|null|\.\.|\s{2}/, `${e.id}: ${s.text}`); }
  }
});
test("their own words are used, and a chosen script is read as written", () => {
  assert.ok(steps("leadership", full).some((s) => s.text === "I ask one more question."));
  assert.ok(steps("introduction", full).some((s) => s.kind === "say" && s.text === "I lead with calm."));
  assert.deepEqual(steps("rehearsal", full, { body: "One.\n\nTwo." }), [{ kind: "say", text: "One." }, { kind: "say", text: "Two." }]);
  assert.match(steps("conversation", null, null, "the missed deadline.")[0]!.text, /talk about the missed deadline\. Picture/);
});
test("a promise reads as one, however it was typed", () => {
  for (const [typed, meant] of [["call my brother on Sunday", "I will call my brother on Sunday."], ["I will call him", "I will call him."], ["I'll rest", "I will rest."], ["I call him", "I will call him."], ["be on time", "I will be on time."], ["no phone after nine", "No phone after nine."], ["never skip lunch", "I never skip lunch."]] as const) assert.equal(promise(typed), meant);
});
test("speaking time counts the voice and its short breaths, not the silences", async () => {
  assert.ok(Math.abs((await speech(5, 2, 0.3)) - 11.2) < 0.4, "short breaths are part of speaking");
  assert.ok(Math.abs((await speech(5, 2, 3)) - 10) < 0.4, "long pauses are not");
  assert.ok(Math.abs((await speech(5, 2, 3, 0.01)) - 10) < 0.4, "a noisy room is not speech");
  assert.equal(await speech(3, 0, 1, 0.0005), 0, "silence is not speech");
});
test("pace is given only when it can be measured", () => {
  const read = steps("rehearsal", null, { body: Array(10).fill("one two three four five six").join("\n\n") });
  assert.equal(pace(read, 30, true), 120);
  assert.equal(pace(read, 30, false), null, "not read to the end");
  assert.equal(pace(read, null, true), null, "not recorded");
  assert.equal(pace(read, 10, true), null, "too little speech");
  assert.equal(pace(read, 300, true), null, "not plausible as reading");
  assert.equal(pace(steps("conversation"), 60, true), null, "their own words, so nobody knows how many");
  assert.ok(stepSeconds({ kind: "do", text: "Say your name." }, 120) > stepSeconds({ kind: "say", text: "Say your name." }, 120));
});
test("practices survive a restart, and nothing points at what was deleted", async () => {
  let n = 0; const folder = mkdtempSync(join(tmpdir(), "become-")), open = async () => Store.open(await openState(folder, () => rmSync(folder, { recursive: true })), { id: () => `id${++n}` });
  const store = await open(), who = await store.add("identity", full), script = await store.add("script", { title: "S", identityId: who.id, mode: "identity", minutes: 3, body: "One." });
  const made = (file: string | null) => store.add("practice", { exercise: "rehearsal", title: "S", identityId: who.id, scriptId: script.id, seconds: 9, file, spoken: file ? 5 : null, pace: null, peaks: [] });
  const quiet = await made(null), heard = await made("p.wav");
  const note = await store.add("reflection", { identityId: null, sessionId: null, practiceId: heard.id, answers: { where: "here" } });
  assert.deepEqual([...store.files()], ["p.wav"]);
  await store.remove("script", script.id);
  assert.equal(store.get("practice", quiet.id)!.scriptId, null); assert.equal(store.get("practice", quiet.id)!.identityId, who.id);
  assert.deepEqual(await store.remove("practice", heard.id), ["p.wav"]);
  assert.equal(store.get("reflection", note.id)!.practiceId, null);
  await store.remove("identity", who.id);
  assert.equal(store.get("practice", quiet.id)!.identityId, null, "kept, like recordings are");
  const other = await store.add("identity", blank), last = await store.add("practice", { exercise: "confidence", title: "C", identityId: other.id, scriptId: null, seconds: 5, file: "q.wav", spoken: 2, pace: null, peaks: [] });
  const again = store.list("practice").map((p) => p.id);
  assert.deepEqual(again.sort(), [quiet.id, last.id].sort());
  assert.deepEqual(await store.remove("identity", other.id, { withContents: true }), ["q.wav"]);
  assert.deepEqual(store.list("practice").map((p) => p.id), [quiet.id]);
  assert.ok(!JSON.stringify(store.archive(["identity", "script", "version", "reflection"])).includes("q.wav"));
});
