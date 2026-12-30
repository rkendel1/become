import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { generated } from "../shared/model.js";
import { allows, entitlement, FREE_VOICE_SECONDS, NOTHING, PRODUCTS, saving, voiceAllowance, type Purchased } from "../shared/plans.js";
import { DELIVERIES, resample, Speaker, Stopped, stretches, Tokenizer, type Bundle, type Model, type Part, type Values } from "../shared/speech.js";
import { sampleProblem } from "../shared/voice.js";
import { Store, type Operation, type State } from "../shared/store.js";

const NOW = 1_800_000_000_000, DAY = 86_400_000;
const bought = (name: string, more: Partial<Purchased> = {}): Purchased => ({ productId: `company.boundry.become.${name}`, active: true, expires: NOW + DAY, ...more });

test("a plan is only what the App Store says it is", () => {
  assert.equal(entitlement([], NOW), NOTHING);
  assert.equal(entitlement([bought("premium.monthly")], NOW).tier, "premium");
  assert.equal(entitlement([bought("premium.yearly"), bought("pro.monthly")], NOW).tier, "pro", "the higher one wins, in any order");
  assert.equal(entitlement([bought("pro.monthly"), bought("premium.yearly")], NOW).tier, "pro");
  assert.equal(entitlement([bought("pro.monthly", { expires: NOW - 1 })], NOW).tier, "free", "ended");
  assert.equal(entitlement([bought("pro.monthly", { active: false })], NOW).tier, "free", "refunded or revoked");
  assert.equal(entitlement([bought("pro.monthly", { expires: null })], NOW).tier, "free", "a subscription without an end is not one of ours");
  assert.equal(entitlement([{ ...bought("x"), productId: "someone.else.pro" }], NOW).tier, "free");
  assert.deepEqual(entitlement([bought("pro.monthly", { expires: NOW - 1, grace: NOW + DAY })], NOW), { ...NOTHING, tier: "pro", productId: "company.boundry.become.pro.monthly", until: NOW + DAY, state: "grace" });
  assert.equal(entitlement([bought("pro.monthly", { expires: NOW - 1, retrying: true })], NOW).tier, "free", "billing retry without grace gives nothing");
  assert.equal(entitlement([bought("pro.monthly", { next: "company.boundry.become.premium.monthly" })], NOW).next, "company.boundry.become.premium.monthly");
  assert.equal(new Set(PRODUCTS.map((p) => p.id)).size, 4);
});
test("what each plan opens, and the free try", () => {
  assert.deepEqual((["free", "premium", "pro"] as const).map((t) => [allows(t, "mirror.guided"), allows(t, "voice")]), [[false, false], [true, false], [true, true]]);
  assert.deepEqual(voiceAllowance("free", 0), { allowed: true, left: FREE_VOICE_SECONDS });
  assert.deepEqual(voiceAllowance("premium", FREE_VOICE_SECONDS + 5), { allowed: false, left: 0 });
  assert.equal(voiceAllowance("pro", 1e6).allowed, true);
  assert.equal(saving(10, 60), 50); assert.equal(saving(5, 60), null); assert.equal(saving(null, 60), null);
});
test("a sample is refused when a voice made from it would be poor", () => {
  assert.equal(sampleProblem({ verdict: "good", spoken: 12 }), null);
  for (const bad of [{ verdict: "good", spoken: 3 }, { verdict: "quiet", spoken: 12 }, { verdict: "loud", spoken: 12 }, { verdict: "silent", spoken: 0 }] as const) assert.ok(sampleProblem(bad));
});

class Memory implements State {
  rows = new Map<string, Map<string, Record<string, unknown>>>();
  async all(c: string) { return [...(this.rows.get(c)?.values() ?? [])]; }
  async commit(ops: Operation[]) { for (const o of ops) { const m = this.rows.get(o.collection) ?? new Map(); this.rows.set(o.collection, m); o.value ? m.set(o.id, o.value) : m.delete(o.id); } }
  async compact() {} async destroy() { this.rows.clear(); }
}
test("deleting a voice takes its files, and what it said only when asked", async () => {
  for (const all of [false, true]) {
    let n = 0; const s = await Store.open(new Memory(), { id: () => `id${++n}` });
    const voice = await s.add("voice", { file: "sample.wav", model: "v.voice", frames: 1, agreed: 1, statement: "Yes" });
    const take = (file: string, more = {}) => s.add("take", { scriptId: "s", name: file, paragraph: 0, file, seconds: 1, start: 0, end: 1, gain: 1, peaks: [], ...more });
    const mine = await take("mine.wav"), its = await take("its.wav", { madeWith: voice.id });
    const session = (file: string, id: string, g: boolean) => s.add("session", { title: file, scriptId: "s", identityId: null, takeIds: [id], mix: {} as never, file, seconds: 1, peaks: [], generated: g, favorite: false });
    await session("a.wav", mine.id, false); await session("b.wav", its.id, true);
    assert.deepEqual([generated(mine), generated(its)], [false, true]);
    assert.ok(["sample.wav", "v.voice"].every((f) => s.files().has(f)), "kept while the voice is");
    const gone = await s.remove("voice", voice.id, { withContents: all });
    assert.deepEqual(gone.sort(), all ? ["b.wav", "its.wav", "sample.wav", "v.voice"] : ["sample.wav", "v.voice"]);
    assert.equal(s.list("voice").length, 0);
    if (!all) assert.equal(generated(s.get("take", its.id)!), true, "still marked as an AI voice");
    assert.ok(s.get("take", mine.id));
    assert.ok(!JSON.stringify(s.archive(["identity", "script", "version", "reflection"])).includes("voice"));
  }
});

test("changing the sample rate keeps a tone and adds nothing", async () => {
  const tone = (rate: number, hz: number) => Float32Array.from({ length: rate }, (_, i) => Math.sin((2 * Math.PI * hz * i) / rate));
  for (const [from, to] of [[24000, 32000], [32000, 24000]] as const) {
    const out = await resample(tone(from, 440), from, to), want = tone(to, 440);
    assert.equal(out.length, to);
    for (let i = 200; i < to - 200; i += 7) assert.ok(Math.abs(out[i]! - want[i]!) < 0.01);
  }
  const high = await resample(tone(32000, 14000), 32000, 24000);
  assert.ok(high.subarray(200, -200).every((v) => Math.abs(v) < 0.02), "what 24 kHz cannot hold is gone, not folded back");
});
test("words are cut only where a reader would breathe", () => {
  const count = (s: string) => s.split(" ").length;
  assert.deepEqual(stretches("i am here. I stay — “calm”", count, 50), ["I am here. I stay, calm."]);
  assert.deepEqual(stretches("One two three. Four five six.", count, 3), ["One two three.", "Four five six."]);
  assert.deepEqual(stretches("one two, three four five six seven", count, 4), ["One two.", "Three four five six.", "Seven."]);
});

/** The real model, when it has been fetched (scripts/voice-model.mjs) and Node's ONNX Runtime is given. */
const folder = join(import.meta.dirname, "../native/assets/voice"), file = (n: string) => new Uint8Array(readFileSync(join(folder, n)));
const bundle = JSON.parse(readFileSync(join(import.meta.dirname, "../native/assets/voice-bundle.json"), "utf8")) as Bundle;
const have = existsSync(join(folder, "main.db")), runtime = process.env.ONNXRUNTIME_NODE;
test("words become the tokens the model was made with", { skip: !have }, () => {
  const t = new Tokenizer(file("tokenizer.db"));
  // From Google's own SentencePiece.
  for (const [text, ids] of JSON.parse(readFileSync(join(import.meta.dirname, "tokens.json"), "utf8")) as Array<[string, number[]]>) assert.deepEqual(t.encode(text), ids, text);
});
test("it speaks, stops when told, and gives its models back", { skip: !have || !runtime }, async () => {
  const ort = createRequire(import.meta.url)(runtime!);
  let open = 0;
  const load = async (part: Part): Promise<Model> => {
    open++;
    const s = await ort.InferenceSession.create(join(folder, `${part}.db`), { intraOpNumThreads: 2 }), wrap = (v: Values) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x instanceof ort.Tensor ? x : new ort.Tensor(x.type, x.data, x.dims)]));
    return { run: async (v, into) => s.run(wrap(v), ...(into ? [{ ...Object.fromEntries(s.outputNames.map((n: string) => [n, null])), ...wrap(into) }] : [])), release: async () => { open--; await s.release(); } };
  };
  const begin = file("begin.db"), speaker = new Speaker(load, bundle, file("tokenizer.db"), new Float32Array(begin.slice(begin.length - 4096).buffer));
  const hum = Float32Array.from({ length: 24000 * 5 }, (_, i) => 0.2 * Math.sin(i / 25) * Math.sin(i / 3000)), voice = await speaker.learn(hum);
  assert.equal(voice.data.length, voice.frames * bundle.conditioning_dim);
  let samples = 0; const seconds = await speaker.say(voice, "I can be calm.", (s) => { samples += s.length; });
  assert.ok(seconds > 0.4 && seconds < 8); assert.equal(samples, Math.round(seconds * 24000));
  await assert.rejects(speaker.say(voice, "I can be calm.", () => undefined, { stopped: () => true }), Stopped);
  assert.equal(open, 0);
  assert.ok(Object.values(DELIVERIES).every((d) => d.temperature > 0));
});
