/** The AI voice on the phone: shared/speech.ts over ONNX Runtime and the model inside the app. Nothing here uses a network. */
import { Asset } from "expo-asset";
import { File, Paths } from "expo-file-system";
import type { InferenceSession, Tensor as OrtTensor } from "onnxruntime-react-native";
import { listen, RATE, readWav, wavHeader } from "../../shared/audio";
import { paragraphs, type Script, type Take, type Voice } from "../../shared/model";
import { resample, Speaker, Stopped, type Bundle, type Delivery, type Model, type Part, type Values } from "../../shared/speech";
import bundle from "../assets/voice-bundle.json";
import { voiceAllowance } from "../../shared/plans";
import { audioFile, db, newId, PRACTICE_PREFIX, remove } from "./db";
import { tier } from "./plans";

const FILES: Record<Part | "tokenizer" | "begin", number> = {
  encoder: require("../assets/voice/encoder.db"), words: require("../assets/voice/words.db"), main: require("../assets/voice/main.db"), flow: require("../assets/voice/flow.db"),
  decoder: require("../assets/voice/decoder.db"), tokenizer: require("../assets/voice/tokenizer.db"), begin: require("../assets/voice/begin.db"),
};
const path = async (name: keyof typeof FILES) => { const asset = Asset.fromModule(FILES[name]); await asset.downloadAsync(); return asset.localUri ?? asset.uri; }; // inside the app already
const SPEECH_RATE = (bundle as unknown as Bundle).sample_rate;

/** The runtime reads a buffer from its beginning, whatever part of it an array shows. */
const whole = (data: Values[string]["data"]) => (data.byteOffset ? data.slice() : data);
async function open(part: Part): Promise<Model> {
  // Loaded only when someone uses the voice: the rest of BECOME must not depend on it.
  const ort = require("onnxruntime-react-native") as typeof import("onnxruntime-react-native");
  const session: InferenceSession = await ort.InferenceSession.create(await path(part), { intraOpNumThreads: 2, interOpNumThreads: 1 });
  const wrap = (values: Values) => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v instanceof ort.Tensor ? v : new ort.Tensor(v.type, whole(v.data) as never, v.dims)])) as Record<string, OrtTensor>;
  const every = Object.fromEntries(session.outputNames.map((n) => [n, null]));
  return { run: async (inputs, into) => (into ? await session.run(wrap(inputs), { ...every, ...wrap(into) }) : await session.run(wrap(inputs))) as unknown as Values, release: () => session.release() };
}
let speaker: Promise<Speaker> | undefined;
const ready = () => (speaker ??= (async () => {
  const [tokenizer, begin] = await Promise.all(["tokenizer", "begin"].map(async (n) => new File(await path(n as "begin")).bytesSync()));
  // The array itself is the end of NumPy's file: 1024 numbers.
  return new Speaker(open, bundle as unknown as Bundle, tokenizer!, new Float32Array(begin!.slice(begin!.length - 4096).buffer));
})().catch((e) => { speaker = undefined; throw e; }));

/** One at a time: two at once would need the memory twice. */
let busy = false;
const alone = async <T,>(work: () => Promise<T>) => { if (busy) throw new Error("Your voice is already busy. Let it finish first."); busy = true; try { return await work(); } finally { busy = false; } };

/** The most of a sample the model can use. */
export const SAMPLE_SECONDS = 15;
/** Learn a voice from what was just read aloud, and keep it. A voice there already is replaced once the new one is kept. */
export const learnVoice = (uri: string, agreement: { agreed: number; statement: string }, keepSample: boolean) => alone(async () => {
  const from = new File(uri), bytes = from.bytesSync(), source = { size: bytes.length, read: (o: number, n: number) => bytes.slice(o, o + n) }, wav = readWav(source), { gain } = await listen(source, wav);
  const pcm = new Int16Array(bytes.slice(wav.offset, wav.offset + wav.bytes).buffer), level = 0.02 / gain * 32768;
  let start = 0; while (start < pcm.length && Math.abs(pcm[start]!) < level) start++;
  const part = pcm.subarray(Math.max(0, start - wav.rate / 10), start + wav.rate * SAMPLE_SECONDS), learned = await (await ready()).learn(await resample(Float32Array.from(part, (v) => (v / 32768) * gain), wav.rate, SPEECH_RATE));
  const model = `${newId()}.voice`, file = keepSample ? `${newId()}.wav` : null, before = db().list("voice"), out = audioFile(model);
  out.create(); out.writeSync(new Uint8Array(learned.data.buffer.slice(learned.data.byteOffset, learned.data.byteOffset + learned.data.byteLength)));
  if (file) from.moveSync(audioFile(file)); else from.delete();
  try { const voice = await db().add("voice", { file, model, frames: learned.frames, ...agreement }); for (const old of before) await remove("voice", old.id); return voice; }
  catch (e) { out.delete(); if (file) audioFile(file).delete(); throw e; }
});
export async function forgetSample(voice: Voice) { if (!voice.file) return; const file = audioFile(voice.file); await db().patch("voice", voice.id, { file: null }); if (file.exists) file.delete(); }

export const VOICE_SECONDS = "voice.seconds";
export const voiceUsed = () => Number(db().setting(VOICE_SECONDS) ?? 0);
/** Sound for some words, at the app's own rate, with its levels. */
async function make(voice: Voice, text: string, delivery: Delivery, progress: ((done: number) => void) | undefined, stopped: () => boolean) {
  // Checked here too, not only on the screen: this is where a voice speaks.
  if (!voiceAllowance(tier(), voiceUsed()).allowed) throw new Error("Your free try is used up. BECOME Pro has no limit.");
  const model = audioFile(voice.model);
  if (!model.exists) throw new Error("Your voice’s file is missing from your iPhone. Make your voice again.");
  const data = new Float32Array(model.bytesSync().slice().buffer), heard: Float32Array[] = [];
  await (await ready()).say({ frames: voice.frames, data }, text, (s) => heard.push(s.slice()), { delivery, ...(progress ? { progress } : {}), stopped });
  const all = new Float32Array(heard.reduce((n, h) => n + h.length, 0)); let at = 0; for (const h of heard) { all.set(h, at); at += h.length; }
  const sound = await resample(all, SPEECH_RATE, RATE), top = sound.reduce((m, v) => Math.max(m, Math.abs(v)), 0), level = 32767 * Math.min(1, 0.95 / (top || 1)); // it can come out louder than a file can hold
  const pcm = Int16Array.from(sound, (v) => v * level), bytes = new Uint8Array(44 + pcm.length * 2);
  bytes.set(wavHeader(pcm.length)); bytes.set(new Uint8Array(pcm.buffer), 44);
  const source = { size: bytes.length, read: (o: number, n: number) => bytes.slice(o, o + n) }, levels = await listen(source, readWav(source)), seconds = pcm.length / RATE;
  if (stopped()) throw new Stopped();
  if (levels.verdict === "silent") throw new Error("Nothing was said. Please try again.");
  await db().set(VOICE_SECONDS, String(voiceUsed() + seconds));
  return { bytes, levels, seconds };
}
/** Say one paragraph. It becomes a take, like any recording, marked as made by the voice. */
export const speakParagraph = (voice: Voice, script: Script, index: number, delivery: Delivery, progress: (done: number) => void, stopped: () => boolean): Promise<Take> => alone(async () => {
  const text = paragraphs(script.body)[index];
  if (!text) throw new Error("That paragraph is no longer in the script.");
  const { bytes, levels, seconds } = await make(voice, text, delivery, progress, stopped), file = `${newId()}.wav`, out = audioFile(file);
  out.create(); out.writeSync(bytes);
  try { return await db().add("take", { scriptId: script.id, name: text.split(" ").slice(0, 5).join(" "), paragraph: index, file, seconds, start: 0, end: seconds, gain: levels.gain, peaks: levels.peaks, madeWith: voice.id, words: text }); }
  catch (e) { out.delete(); throw e; }
});
/** A few words to judge the voice by. Kept only until the screen closes. */
export const sayPreview = (voice: Voice, text: string, stopped: () => boolean) => alone(async () => {
  const { bytes } = await make(voice, text, "natural", undefined, stopped), out = new File(Paths.document, `${PRACTICE_PREFIX}preview-${Date.now()}.wav`);
  out.create(); out.writeSync(bytes);
  return out.uri;
});
