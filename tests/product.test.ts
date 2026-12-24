/** The product's own logic, on the real algorithms: a real FeltDB, real WAV files, real encryption. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { layout, listen, RATE, readWav, render, wavHeader, type Source } from "../shared/audio.js";
import { compose, redrafted, firstPerson, QUALITY_NAMES, readingSeconds, secondLook } from "../shared/compose.js";
import { AMBIENCES, DEFAULT_MIX, TEXT_KINDS, type Mode } from "../shared/model.js";
import { daysLabel, daysListened, nextTime } from "../shared/routines.js";
import { openState } from "../shared/feltdb-state.js";
import { Store } from "../shared/store.js";
import { accountKey, fromBase64, newCode, open, readCode, seal, toBase64 } from "../shared/vault.js";

let n = 0;
const fresh = async (folder = mkdtempSync(join(tmpdir(), "become-"))) => {
  const state = await openState(folder, () => rmSync(folder, { recursive: true }));
  return { folder, state, store: await Store.open(state, { id: () => `id${++n}`, now: () => 1_000_000 + ++n }) };
};
const onDisk = (folder: string) => readdirSync(folder).map((f) => readFileSync(join(folder, f), "utf8")).join("\n");
const blank = { name: "Calm", description: "", traits: [] as string[], behaviors: "", challenges: "", beliefs: "", feelings: "", situations: "", motivations: "", language: "" };
const random = (k: number) => new Uint8Array(randomBytes(k));
const memory = (bytes: Uint8Array): Source => ({ size: bytes.length, read: (o, l) => bytes.slice(o, o + l) });
const tone = (seconds: number, amplitude = 0.3, hz = 200) => {
  const count = Math.round(seconds * RATE), pcm = new Int16Array(count);
  for (let i = 0; i < count; i++) pcm[i] = Math.sin((2 * Math.PI * hz * i) / RATE) * amplitude * 32767;
  const all = new Uint8Array(44 + count * 2); all.set(wavHeader(count)); all.set(new Uint8Array(pcm.buffer), 44); return all;
};
const collect = () => { const parts: Uint8Array[] = []; return { sink: { write: (b: Uint8Array) => void parts.push(b.slice()) }, bytes: () => new Uint8Array(Buffer.concat(parts)) }; };
const rms = (pcm: Int16Array, from: number, to: number) => { let s = 0; const a = Math.round(from * RATE), b = Math.round(to * RATE); for (let i = a; i < b; i++) s += (pcm[i]! / 32768) ** 2; return Math.sqrt(s / (b - a)); };

test("everything is still there after the app is closed and opened again", async () => {
  const { folder, store } = await fresh();
  const identity = await store.add("identity", blank);
  const script = await store.add("script", { title: "One", identityId: identity.id, mode: "identity", minutes: 3, body: "First." });
  await store.rewrite(script.id, "Second.");
  await store.set("welcomed", "1");
  const copy = `${folder}-reopened`; cpSync(folder, copy, { recursive: true }); // as after a force quit: nothing was closed
  const again = (await fresh(copy)).store;
  assert.equal(again.get("script", script.id)!.body, "Second.");
  assert.deepEqual(again.list("version").map((v) => v.body), ["First."]);
  assert.equal(again.setting("welcomed"), "1");
});

test("deleting removes what depends on it, keeps the rest, and names the audio to delete", async () => {
  const { store } = await fresh();
  const identity = await store.add("identity", blank);
  const script = await store.add("script", { title: "One", identityId: identity.id, mode: "identity", minutes: 3, body: "x" });
  const take = await store.add("take", { scriptId: script.id, name: "Take", paragraph: null, file: "t.wav", seconds: 1, start: 0, end: 1, gain: 1, peaks: [] });
  const session = await store.add("session", { title: "One", scriptId: script.id, identityId: identity.id, takeIds: [take.id], mix: DEFAULT_MIX, file: "s.wav", seconds: 1, peaks: [], favorite: false });
  const list = await store.add("playlist", { name: "Mornings", sessionIds: [session.id] });
  const routine = await store.add("routine", { name: "Morning", sessionId: session.id, days: [2], hour: 7, minute: 0, enabled: true, notificationIds: [] });
  await store.add("play", { sessionId: session.id, seconds: 60, completed: true });
  assert.deepEqual(await store.remove("identity", identity.id), []);
  assert.equal(store.get("script", script.id)!.identityId, null, "its scripts stay");
  assert.deepEqual((await store.remove("script", script.id)).sort(), ["s.wav", "t.wav"]);
  assert.deepEqual(store.get("playlist", list.id)!.sessionIds, []);
  assert.equal(store.get("routine", routine.id)!.sessionId, null);
  assert.equal(store.list("play").length, 0);
});

test("deleting an identity with its contents takes its scripts and recordings too", async () => {
  const { store } = await fresh();
  const identity = await store.add("identity", blank);
  const script = await store.add("script", { title: "One", identityId: identity.id, mode: "identity", minutes: 3, body: "x" });
  await store.add("session", { title: "One", scriptId: script.id, identityId: identity.id, takeIds: [], mix: DEFAULT_MIX, file: "s.wav", seconds: 1, peaks: [], favorite: false });
  assert.deepEqual(await store.remove("identity", identity.id, { withContents: true }), ["s.wav"]);
  assert.equal(store.list("script").length + store.list("session").length, 0);
});

test("erasing everything leaves none of the words on disk", async () => {
  const { folder, store } = await fresh();
  await store.add("identity", { ...blank, description: "UNMISTAKABLE-WORDS" });
  await store.set("name", "UNMISTAKABLE-NAME");
  await store.erase();
  assert.equal(store.list("identity").length, 0);
  assert.ok(!onDisk(folder).includes("UNMISTAKABLE"), "no file holds them");
  await store.add("identity", blank);
  assert.equal(store.list("identity").length, 1, "and the app goes on working");
});

test("a backup carries words and never audio; restoring keeps the later edit", async () => {
  const a = (await fresh()).store, b = (await fresh()).store;
  const identity = await a.add("identity", blank);
  await a.add("take", { scriptId: "x", name: "Take", paragraph: null, file: "t.wav", seconds: 1, start: 0, end: 1, gain: 1, peaks: [] });
  const code = newCode(random);
  const sealed = seal(code, JSON.stringify(a.archive(TEXT_KINDS)), random);
  assert.ok(!sealed.includes("Calm"));
  const archive = JSON.parse(open(code, sealed));
  assert.equal(await b.merge(archive), 1);
  assert.equal(b.list("take").length, 0);
  await b.patch("identity", identity.id, { name: "Calmer" });
  assert.equal(await b.merge(archive), 0);
  assert.equal(b.get("identity", identity.id)!.name, "Calmer");
});

test("deleting one thing takes its words off the disk too, and leaves the rest", async () => {
  const { folder, store } = await fresh();
  const gone = await store.add("identity", { ...blank, description: "WORDS-TO-DELETE" });
  await store.add("identity", { ...blank, description: "WORDS-TO-KEEP" });
  assert.ok(onDisk(folder).includes("WORDS-TO-DELETE"));
  await store.remove("identity", gone.id);
  assert.ok(!onDisk(folder).includes("WORDS-TO-DELETE")); assert.ok(onDisk(folder).includes("WORDS-TO-KEEP"));
});

test("a change that cannot be saved is not shown", async () => {
  const { store, state } = await fresh();
  state.commit = async () => { throw new Error("disk full"); };
  await assert.rejects(store.add("identity", blank), /disk full/);
  assert.equal(store.list("identity").length, 0);
});

test("recovery codes: readable, forgiving to type, and the only way in", () => {
  const code = newCode(random);
  assert.match(code, /^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/);
  assert.equal(readCode(` ${code.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l")} `), code);
  assert.equal(readCode("nope"), null);
  assert.match(accountKey(code), /^[A-Za-z0-9_-]{43}$/, "the form the server accepts");
  const sealed = seal(code, "héllo — ok", random);
  assert.equal(open(code, sealed), "héllo — ok");
  assert.throws(() => open(newCode(random), sealed), /could not be opened/);
  assert.throws(() => open(code, `${sealed.slice(0, -4)}AAAA`), /could not be opened/);
  for (const k of [0, 1, 2, 3, 61]) { const bytes = random(k); assert.deepEqual(fromBase64(toBase64(bytes)), bytes); }
});

test("a mix has the length promised, silence where the pauses are, and the voice where it belongs", async () => {
  const voice = memory(tone(2)), out = collect();
  const plan = { clips: [{ source: voice, start: 0.5, end: 1.5, gain: 1 }, { source: voice, start: 0, end: 2, gain: 1 }], voice: 1, level: 0, pause: 3, fade: 4, rounds: 2 };
  const promised = layout(plan.clips, plan, false).seconds;
  const made = await render(plan, out.sink);
  const wav = readWav(memory(out.bytes())), pcm = new Int16Array(out.bytes().slice(wav.offset).buffer);
  assert.ok(Math.abs(wav.seconds - promised) < 0.001 && made.seconds === wav.seconds);
  assert.ok(rms(pcm, 0.5, 1.3) > 0.2, "first clip"); assert.equal(rms(pcm, 1.5, 4.3), 0, "pause"); assert.ok(rms(pcm, 4.5, 6.3) > 0.2, "second clip");
});

test("the background fades in and out, loops, and the mix never clips", async () => {
  const out = collect();
  await render({ clips: [{ source: memory(tone(20, 0.9)), start: 0, end: 20, gain: 1.4 }], background: memory(tone(3, 0.5, 90)), voice: 1, level: 1, pause: 3, fade: 4, rounds: 1 }, out.sink);
  const wav = readWav(memory(out.bytes())), pcm = new Int16Array(out.bytes().slice(wav.offset).buffer);
  assert.ok(rms(pcm, 0, 0.3) < 0.03 && rms(pcm, 3, 3.9) > 0.2, "fades in");
  assert.ok(rms(pcm, wav.seconds - 0.3, wav.seconds) < 0.03, "fades out");
  assert.ok(pcm.every((v) => v > -32768 && v < 32767), "no sample hits the limit");
});

test("a recording cut off before its header was finished is still readable", () => {
  const whole = tone(1);
  for (const length of [0, 0xffffffff]) { const cut = whole.slice(); new DataView(cut.buffer).setUint32(40, length, true); assert.equal(readWav(memory(cut)).seconds, 1); }
  assert.throws(() => readWav(memory(new Uint8Array(100))), /not a WAV/);
});

test("quiet, silent and overloaded recordings are told apart, and quiet speech is lifted", async () => {
  const judge = async (a: number) => { const s = memory(tone(2, a)); return listen(s, readWav(s)); };
  assert.equal((await judge(0.3)).verdict, "good"); assert.equal((await judge(0)).verdict, "silent"); assert.equal((await judge(1)).verdict, "loud");
  const quiet = await judge(0.01); assert.equal(quiet.verdict, "quiet"); assert.ok(quiet.gain > 5);
});

test("every background sound in the app is a clean loop at the studio's rate", () => {
  for (const { id } of AMBIENCES.filter((a) => a.id !== "none")) {
    const bytes = new Uint8Array(readFileSync(new URL(`../native/assets/ambience/${id}.wav`, import.meta.url))), wav = readWav(memory(bytes));
    assert.equal(wav.rate, RATE);
    const pcm = new Int16Array(bytes.slice(wav.offset).buffer);
    let usual = 0; for (let i = 1; i < pcm.length; i++) usual = Math.max(usual, Math.abs(pcm[i]! - pcm[i - 1]!));
    assert.ok(Math.abs(pcm[0]! - pcm.at(-1)!) <= usual, `${id} has no click where it loops`);
  }
});

test("people's own words become sentences they can say", () => {
  const cases: Array<[string, string]> = [["listen before I speak", "I listen before I speak."], ["They stay steady", "I stay steady."], ["They are patient", "I am patient."], ["to be kind", "I am kind."], ["Asks one clear question", "I ask one clear question."], ["Warm hands, a slow breath", "Warm hands, a slow breath."], ["Boundaries matter to me", "Boundaries matter to me."], ["calmly explains why", "I calmly explain why."], ["tries again", "I try again."], ["When i'm tired, I rest", "When I'm tired, I rest."], ["- My voice matters", "My voice matters."], ["am ready!", "I am ready!"]];
  for (const [from, to] of cases) assert.equal(firstPerson(from), to);
});

test("a draft for every mode and length is first person, unrepeated, honest about its length, and needs no second look", () => {
  const rich = { ...blank, traits: ["Composure", "Courage", "Focus"], behaviors: "listen before I speak\nprepare the night before", beliefs: "My voice belongs in the room", situations: "Difficult conversations" };
  for (const mode of ["identity", "confidence", "performance", "reflection"] as Mode[]) for (const minutes of [3, 5, 10, 15]) for (let seed = 0; seed < 4; seed++) for (const who of [blank, rich]) {
    const d = compose(who, mode, minutes, mode === "performance" ? "the board meeting" : "", seed), parts = d.body.split("\n\n");
    assert.equal(new Set(parts).size, parts.length, "nothing said twice");
    assert.deepEqual(secondLook(d.body), []);
    assert.ok(!/undefined|null|\bi\b|\.\./.test(d.body), d.body);
    assert.ok(d.seconds <= minutes * 66 || d.seconds < 150, `${mode} ${minutes}: ${d.seconds}`);
    assert.equal(d.seconds, readingSeconds(d.body));
    if (who === rich && mode !== "reflection") assert.match(d.body, /I listen before I speak\./);
  }
  assert.notEqual(compose(rich, "identity", 5, "", 0).body, compose(rich, "identity", 5, "", 1).body);
  assert.ok(QUALITY_NAMES.length >= 12);
});

test("wording that overclaims or hurts gets a gentle note", () => {
  assert.equal(secondLook("This reprograms my subconscious.").length, 1);
  assert.equal(secondLook("I never feel fear.").length, 1);
  assert.equal(secondLook("I am not a failure.").length, 1);
});

test("routines know when they come round, and listening is counted without streaks", () => {
  const monday = new Date(2026, 11, 21, 8, 0);
  assert.equal(nextTime({ days: [2], hour: 7, minute: 0, enabled: true }, monday)!.getDate(), 28);
  assert.equal(nextTime({ days: [2, 3], hour: 9, minute: 0, enabled: true }, monday)!.getDate(), 21);
  assert.equal(nextTime({ days: [2], hour: 7, minute: 0, enabled: false }, monday), null);
  assert.equal(daysLabel([2, 3, 4, 5, 6]), "Weekdays"); assert.equal(daysLabel([1, 3]), "Sun, Tue");
  const play = (days: number, seconds: number) => ({ id: "", updated: 0, created: new Date(2026, 11, 21 - days, 7).getTime(), sessionId: "", seconds, completed: true });
  assert.equal(daysListened([play(0, 60), play(0, 90), play(2, 60), play(3, 5), play(9, 60)], monday), 2);
});

test("a quality can be a noun or an adjective, and the draft still reads as a sentence", () => {
  const body = compose({ ...blank, name: "x", traits: ["Playful", "Tenderness"] } as never, "identity", 5).body;
  assert.match(body, /I am practicing being playful and tenderness\./); assert.match(body, /practice being playful|what being playful looks/); assert.doesNotMatch(body, /practice playful/);
});

test("a different draft is different, even when the count lands on the words already there", () => {
  const rich = { ...blank, traits: ["Composure", "Courage", "Focus"], behaviors: "listen before I speak" } as never;
  const script = { mode: "identity" as const, minutes: 5 }, now = compose(rich, "identity", 5, "", 1).body, made = redrafted(rich, script, now);
  assert.ok(made.body && made.body !== now); assert.equal(made.count, 2);
  assert.notEqual(redrafted(rich, { ...script, drafts: made.count }, made.body).body, made.body);
});
