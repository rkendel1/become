/**
 * Speech in the person's own voice, made where this runs. The model is Kyutai's Pocket TTS (weights CC BY 4.0) in its
 * ONNX form; this is everything around it: words to tokens, the voice from a sample, the loop that makes sound.
 * The ONNX runtime is handed in, so the phone and the tests run the same code. There is no network here.
 */
export type Data = Float32Array | BigInt64Array | Uint8Array;
export interface Tensor { type: "float32" | "int64" | "bool"; data: Data; dims: readonly number[] }
export type Values = Record<string, Tensor>;
/** One loaded model. */
export interface Model { /** `into`: buffers to write results to, instead of new ones. */ run(inputs: Values, into?: Values): Promise<Values>; release(): Promise<void> }
export type Part = "encoder" | "words" | "main" | "flow" | "decoder";
interface Slot { input_name: string; output_name: string; dtype: Tensor["type"]; fill: string; shape: number[] }
export interface Bundle { sample_rate: number; frame_rate: number; samples_per_frame: number; latent_dim: number; conditioning_dim: number; max_token_per_chunk: number; flow_lm_state_manifest: Slot[]; mimi_state_manifest: Slot[] }

/** SentencePiece's unigram model, as this tokenizer uses it: no normalizing table, and bytes for anything unknown. */
export class Tokenizer {
  #pieces: string[] = []; #ids = new Map<string, number>(); #scores: number[] = []; #bytes = new Map<number, number>(); #longest = 0; #worst = 0;
  constructor(file: Uint8Array) {
    const view = new DataView(file.buffer, file.byteOffset, file.length);
    const number = (at: number): [number, number] => { let v = 0, shift = 1; for (;;) { const b = file[at++]!; v += (b & 127) * shift; if (b < 128) return [v, at]; shift *= 128; } };
    const skip = (wire: number, at: number) => { if (wire === 0) return number(at)[1]; if (wire === 1) return at + 8; if (wire === 5) return at + 4; const [n, next] = number(at); return next + n; };
    for (let at = 0; at < file.length; ) {
      const [tag, next] = number(at); at = next;
      if (tag >> 3 !== 1) { at = skip(tag & 7, at); continue; }
      const [length, start] = number(at), end = start + length;
      let text = "", score = 0, kind = 1;
      for (let p = start; p < end; ) {
        const [t, q] = number(p); p = q;
        if (t === 10) { const [n, s] = number(p); text = utf8(file.subarray(s, s + n)); p = s + n; }
        else if (t === 21) { score = view.getFloat32(p, true); p += 4; }
        else if (t === 24) [kind, p] = number(p);
        else p = skip(t & 7, p);
      }
      const id = this.#pieces.length; this.#pieces.push(text); this.#scores.push(score);
      if (kind === 6) this.#bytes.set(parseInt(text.slice(3, 5), 16), id);
      else if (kind === 1 || kind === 4) { this.#ids.set(text, id); this.#longest = Math.max(this.#longest, text.length); this.#worst = Math.min(this.#worst, score); }
      at = end;
    }
  }
  encode(text: string): number[] {
    const s = `▁${text.replace(/ +/g, " ").trim().replace(/ /g, "▁")}`, best = new Array<number>(s.length + 1).fill(-Infinity), from = new Array<number>(s.length + 1).fill(0), id = new Array<number>(s.length + 1).fill(-1);
    best[0] = 0;
    for (let i = 0; i < s.length; i++) {
      if (best[i] === -Infinity) continue;
      const wide = s.codePointAt(i)! > 0xffff ? 2 : 1;
      let single = false;
      for (let n = 1; n <= this.#longest && i + n <= s.length; n++) {
        const found = this.#ids.get(s.slice(i, i + n));
        if (found === undefined) continue;
        if (n === wide) single = true;
        const score = best[i]! + this.#scores[found]!;
        if (score > best[i + n]!) { best[i + n] = score; from[i + n] = i; id[i + n] = found; }
      }
      const score = best[i]! + this.#worst - 10;
      if (!single && score > best[i + wide]!) { best[i + wide] = score; from[i + wide] = i; id[i + wide] = -1; }
    }
    const out: number[][] = [];
    for (let at = s.length; at > 0; at = from[at]!) out.push(id[at]! >= 0 ? [id[at]!] : bytesOf(s.slice(from[at]!, at)).map((b) => this.#bytes.get(b) ?? 0));
    return out.reverse().flat();
  }
}
const bytesOf = (text: string) => [...unescape(encodeURIComponent(text))].map((c) => c.charCodeAt(0));
const utf8 = (bytes: Uint8Array) => { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return decodeURIComponent(escape(s)); };

/** Marks the model has never seen, as ones it has. */
const plain = (text: string) => text.replace(/[‘’ʼ]/g, "'").replace(/[“”«»]/g, "").replace(/\s*[—–]\s*/g, ", ").replace(/…/g, "...").replace(/\s+/g, " ").trim();
/** Short stretches, each a sentence or a few, since the model was made for those. Never cut inside a word. */
export function stretches(text: string, count: (s: string) => number, most: number): string[] {
  const split = (s: string, at: RegExp) => s.split(at).map((p) => p.trim()).filter(Boolean);
  const small = split(plain(text), /(?<=[.!?])\s+/).flatMap((s) => (count(s) <= most ? [s] : split(s, /(?<=[,;:])\s+/))).flatMap((s) => {
    if (count(s) <= most) return [s];
    const out = [""]; for (const w of s.split(" ")) { const next = `${out.at(-1)} ${w}`.trim(); if (out.at(-1) && count(next) > most) out.push(w); else out[out.length - 1] = next; } return out;
  });
  const out: string[] = [];
  for (const s of small) { const next = out.length ? `${out.at(-1)} ${s}` : s; if (out.length && count(next) <= most) out[out.length - 1] = next; else out.push(s); }
  return out.map((s) => { const t = s[0]!.toUpperCase() + s.slice(1); return /\d$/.test(t) || t.at(-1)!.toLowerCase() !== t.at(-1)!.toUpperCase() ? `${t}.` : t.replace(/[,;:]$/, "."); });
}

const float = (data: Float32Array, dims: number[]): Tensor => ({ type: "float32", data, dims });
const fresh = (slots: Slot[]): Values => Object.fromEntries(slots.map((s) => {
  const n = s.shape.reduce((a, b) => a * b, 1);
  const data = s.dtype === "int64" ? new BigInt64Array(n) : s.dtype === "bool" ? new Uint8Array(n).fill(s.fill === "ones" ? 1 : 0) : new Float32Array(n).fill(s.fill === "nan" ? NaN : s.fill === "ones" ? 1 : 0);
  return [s.input_name, { type: s.dtype, data, dims: s.shape }];
}));
const next = (slots: Slot[], out: Values): Values => Object.fromEntries(slots.map((s) => [s.input_name, out[s.output_name]!]));

/** The big caches of a state, to be written over: two sets take turns, so a step makes no new 25 MB. */
const spare = (slots: Slot[]): Values => Object.fromEntries(slots.filter((s) => s.shape.length > 3).map((s) => [s.output_name, float(new Float32Array(s.shape.reduce((a, b) => a * b, 1)), s.shape)]));

/** A bell-shaped random number; `random` gives 0 to 1. */
const normal = (random: () => number) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
/** Change the sample rate with a windowed sinc, so nothing folds back into the voice. */
export async function resample(input: Float32Array, from: number, to: number): Promise<Float32Array> {
  if (from === to) return input;
  const ratio = from / to, out = new Float32Array(Math.floor(input.length / ratio)), cut = Math.min(1, to / from) * 0.94, half = Math.ceil(16 / cut);
  const g = gcd(from, to), phases = to / g, taps = half * 2, table = new Float32Array(phases * taps);
  for (let p = 0; p < phases; p++) for (let k = 0; k < taps; k++) { const x = k - half + 1 - p / phases, w = 0.42 + 0.5 * Math.cos((Math.PI * x) / half) + 0.08 * Math.cos((2 * Math.PI * x) / half), a = Math.PI * x * cut; table[p * taps + k] = Math.abs(x) >= half ? 0 : cut * w * (a === 0 ? 1 : Math.sin(a) / a); }
  const step = from / g;
  for (let i = 0; i < out.length; i++) {
    if (i % 16000 === 15999) await new Promise((r) => setTimeout(r)); // let the screen move
    const at = i * step, whole = Math.floor(at / phases), row = (at % phases) * taps; let sum = 0; for (let k = 0; k < taps; k++) { const j = whole + k - half + 1; if (j >= 0 && j < input.length) sum += input[j]! * table[row + k]!; } out[i] = sum;
  }
  return out;
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** How it is said. More temperature is livelier and less predictable; the rest is what the studio already does. */
export const DELIVERIES = { calm: { name: "Calm", temperature: 0.45, gap: 0.55 }, natural: { name: "Natural", temperature: 0.7, gap: 0.3 }, lively: { name: "Lively", temperature: 0.9, gap: 0.18 } } as const;
export type Delivery = keyof typeof DELIVERIES;
/** A voice, as numbers the model understands. It cannot be played, but it can speak: it is as private as a recording. */
export interface Voice { frames: number; data: Float32Array }
export class Stopped extends Error { constructor() { super("Stopped."); } }

export class Speaker {
  #open: (part: Part) => Promise<Model>; #bundle: Bundle; #tokens: Tokenizer; #begin: Float32Array;
  constructor(open: (part: Part) => Promise<Model>, bundle: Bundle, tokenizer: Uint8Array, begin: Float32Array) { this.#open = open; this.#bundle = bundle; this.#tokens = new Tokenizer(tokenizer); this.#begin = begin; }

  /** The voice in a sample, 5 to 30 seconds of clear speech at the model's own rate. */
  async learn(samples: Float32Array): Promise<Voice> {
    const frame = this.#bundle.samples_per_frame, whole = samples.subarray(0, Math.floor(samples.length / frame) * frame), encoder = await this.#open("encoder");
    try { const { latents } = await encoder.run({ audio: float(whole, [1, 1, whole.length]) }); return { frames: latents!.dims[1]!, data: latents!.data as Float32Array }; } finally { await encoder.release(); }
  }

  /** Speak. `heard` gets each piece of sound in order; the return is how many seconds were made. */
  async say(voice: Voice, text: string, heard: (samples: Float32Array) => void, options: { delivery?: Delivery; random?: () => number; progress?: (done: number) => void; stopped?: () => boolean } = {}): Promise<number> {
    const b = this.#bundle, { temperature, gap } = DELIVERIES[options.delivery ?? "natural"], random = options.random ?? Math.random, spread = Math.sqrt(temperature), none = float(new Float32Array(0), [1, 0, b.latent_dim]), silent = float(new Float32Array(0), [1, 0, b.conditioning_dim]), zero = float(new Float32Array([0]), [1, 1]), one = float(new Float32Array([1]), [1, 1]);
    const parts = stretches(text, (s) => this.#tokens.encode(s).length, b.max_token_per_chunk), open: Model[] = [];
    const load = async (part: Part) => { const m = await this.#open(part); open.push(m); return m; };
    let made = 0;
    try {
      const words = await load("words"), main = await load("main"), flow = await load("flow"), decoder = await load("decoder");
      const sample = new Float32Array(this.#begin.length + voice.data.length); sample.set(this.#begin); sample.set(voice.data, this.#begin.length);
      const known = next(b.flow_lm_state_manifest, await main.run({ sequence: none, text_embeddings: float(sample, [1, sample.length / b.conditioning_dim, b.conditioning_dim]), ...fresh(b.flow_lm_state_manifest) }));
      const sets = [spare(b.flow_lm_state_manifest), spare(b.flow_lm_state_manifest)];
      for (const [n, part] of parts.entries()) {
        const ids = this.#tokens.encode(part), { embeddings } = await words.run({ token_ids: { type: "int64", data: BigInt64Array.from(ids, BigInt), dims: [1, ids.length] } });
        let state = next(b.flow_lm_state_manifest, await main.run({ sequence: none, text_embeddings: embeddings!, ...known }, sets[1])), sound = fresh(b.mimi_state_manifest), last = float(new Float32Array(b.latent_dim).fill(NaN), [1, 1, b.latent_dim]), ends = -1, waiting: Float32Array[] = [];
        const after = part.split(" ").length <= 4 ? 5 : 3, most = Math.ceil((ids.length / 3 + 2) * b.frame_rate);
        const speak = async () => {
          if (!waiting.length) return;
          const latent = new Float32Array(waiting.length * b.latent_dim); waiting.forEach((w, i) => latent.set(w, i * b.latent_dim));
          const out = await decoder.run({ latent: float(latent, [1, waiting.length, b.latent_dim]), ...sound }); sound = next(b.mimi_state_manifest, out); waiting = [];
          const samples = out.audio_frame!.data as Float32Array; made += samples.length; heard(samples);
        };
        for (let step = 0; step < most; step++) {
          if (options.stopped?.()) throw new Stopped();
          const out = await main.run({ sequence: last, text_embeddings: silent, ...state }, sets[step % 2]); state = next(b.flow_lm_state_manifest, out);
          if (ends < 0 && (out.eos_logit!.data as Float32Array)[0]! > -4) ends = step;
          if (ends >= 0 && step >= ends + after) break;
          const x = Float32Array.from({ length: b.latent_dim }, () => normal(random) * spread), { flow_dir } = await flow.run({ c: out.conditioning!, s: zero, t: one, x: float(x, [1, b.latent_dim]) });
          const latent = Float32Array.from(x, (v, i) => v + (flow_dir!.data as Float32Array)[i]!);
          waiting.push(latent); last = float(latent, [1, 1, b.latent_dim]);
          if (waiting.length === 12) await speak();
          options.progress?.(Math.min(0.99, (n + Math.min(1, step / (ids.length * 3.6))) / parts.length));
        }
        await speak();
        if (n < parts.length - 1) { const rest = new Float32Array(Math.round(gap * b.sample_rate)); made += rest.length; heard(rest); }
      }
    } finally { for (const m of open) await m.release(); }
    options.progress?.(1);
    return made / b.sample_rate;
  }
}
