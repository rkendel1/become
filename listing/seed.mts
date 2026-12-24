/**
 * Fills a Simulator's copy of BECOME for the App Store pictures, through the app's own store, composer and mixer.
 *   npx tsx listing/seed.mts <the app's Documents folder>
 * On a Mac the voice is spoken by `say`; elsewhere a stand-in tone, enough to try the script.
 */
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { listen, readWav, RATE, render, wavHeader, type Source } from "../shared/audio.js";
import { compose } from "../shared/compose.js";
import { openState } from "../shared/feltdb-state.js";
import { DEFAULT_MIX, type AmbienceId, type Identity, type Mode } from "../shared/model.js";
import { Store } from "../shared/store.js";

const documents = process.argv[2]!, folder = join(documents, "become"), audio = join(documents, "audio");
for (const d of [folder, audio]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
const DAY = 86_400_000;
let clock = Date.now() - 12 * DAY;
const store = await Store.open(await openState(folder, () => fs.rmSync(folder, { recursive: true })), { id: randomUUID, now: () => (clock += 1000) });
const source = (path: string): Source => { const b = fs.readFileSync(path); return { size: b.length, read: (o, n) => new Uint8Array(b.subarray(o, o + n)) }; };
function speak(text: string, path: string) {
  if (process.platform === "darwin") { execFileSync("say", ["-r", "135", "-o", path, `--data-format=LEI16@${RATE}`, text]); return; }
  const n = RATE * Math.round(text.length / 14), s = new Int16Array(n);
  for (let i = 0; i < n; i++) s[i] = 9000 * Math.sin(i / 25) * Math.max(0, Math.sin(i / RATE * 2.1)) * (0.5 + 0.5 * Math.sin(i / RATE / 3));
  fs.writeFileSync(path, Buffer.concat([wavHeader(n), new Uint8Array(s.buffer)]));
}
const blank = { description: "", traits: [] as string[], behaviors: "", challenges: "", beliefs: "", feelings: "", situations: "", motivations: "", language: "" };
const person = (name: string, more: Partial<Identity>) => store.add("identity", { ...blank, name, ...more });
async function recording(identity: Identity, mode: Mode, minutes: number, title: string, ambience: AmbienceId, favorite: boolean, context = "", rounds = 1) {
  const draft = compose(identity, mode, minutes, context, 1), script = await store.add("script", { title, identityId: identity.id, mode, minutes, body: draft.body, context });
  const file = `${randomUUID()}.wav`; speak(draft.body, join(audio, file));
  const voice = source(join(audio, file)), wav = readWav(voice), levels = await listen(voice, wav);
  const take = await store.add("take", { scriptId: script.id, name: "Reading 1", paragraph: null, file, seconds: wav.seconds, start: 0, end: wav.seconds, gain: levels.gain, peaks: levels.peaks });
  const mix = { ...DEFAULT_MIX, ambience, rounds }, made = `${randomUUID()}.wav`, out = fs.openSync(join(audio, made), "w");
  const done = await render({ clips: [{ source: voice, start: 0, end: wav.seconds, gain: levels.gain }], ...(ambience === "none" ? {} : { background: source(join(import.meta.dirname, `../native/assets/ambience/${ambience}.wav`)) }), voice: mix.voice, level: mix.background, pause: mix.pause, fade: mix.fade, rounds }, { write: (b) => fs.writeSync(out, b) });
  fs.closeSync(out);
  clock += DAY;
  return store.add("session", { title, scriptId: script.id, identityId: identity.id, takeIds: [take.id], mix, file: made, ...done, favorite });
}
const parent = await person("The patient parent", { description: "I am a parent who listens before I fix.", traits: ["Patience", "Warmth"], behaviors: "I sit down so we are eye to eye\nI let the silence last", challenges: "When I am tired, I say so instead of raising my voice", beliefs: "I can repair a bad morning" });
const night = await recording(parent, "reflection", 3, "After a long day", "rain", false, "I put my phone in the other room and we read two chapters");
const finisher = await person("The one who finishes", { description: "I finish what matters and let the rest go.", traits: ["Focus", "Discipline", "Honesty"], behaviors: "I choose one thing before I open my laptop\nI stop when I said I would", challenges: "When it gets dull, I do ten more minutes" });
const focus = await recording(finisher, "identity", 3, "One thing at a time", "low", true);
const leader = await person("The calm leader", { description: "I am someone who leads with calm and says what is true.", traits: ["Composure", "Curiosity", "Courage"], behaviors: "I ask one more question before I decide\nI say the hard thing kindly, and early", challenges: "When I feel rushed, I slow my first sentence down", beliefs: "I can be calm and still be clear", feelings: "I feel steady, and a little lighter", situations: "Monday planning meeting\nReviews with the board", motivations: "I want my team to feel safe telling me the truth", language: "One thing at a time" });
const board = await recording(leader, "performance", 3, "Before the board meeting", "still", false, "the board meeting on Thursday");
const calm = await recording(leader, "identity", 5, "Before a hard conversation", "shore", true, "", 2);
clock = Date.now() - 6 * DAY;
for (const [s, completed] of [[night, true], [focus, true], [board, false], [calm, true], [board, true], [calm, true]] as const) { clock += 0.9 * DAY; await store.add("play", { sessionId: s.id, seconds: completed ? Math.round(s.seconds) : 74, completed }); }
await store.add("playlist", { name: "Mornings", sessionIds: [calm.id, focus.id] });
await store.add("routine", { name: "Morning", sessionId: calm.id, days: [2, 3, 4, 5, 6], hour: 7, minute: 30, enabled: true, notificationIds: [] });
await store.add("reflection", { identityId: leader.id, sessionId: calm.id, answers: { where: "In the planning meeting. I waited, and Sam finished the thought.", different: "I asked what we were missing before I gave my view.", reinforce: "Slow first sentences." } });
await store.set("focus", leader.id);
// Only a build made for tests looks at this (native/lib/plans.ts).
if (process.argv[3]) await store.set("test.tier", process.argv[3]);
// Closes FeltDB without erasing: compaction ends the journal, and the lock names this folder's old holder.
fs.rmSync(join(folder, "owner.lock"), { force: true });
console.log(fs.readdirSync(folder), fs.readdirSync(audio).length, "audio files");
