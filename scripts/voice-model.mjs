/**
 * Puts the voice model where the app is built from: native/assets/voice/ (146 MB, not in git). Runs before every iOS
 * build and does nothing when it is already there. Each file is pinned to one commit and checked by its SHA-256.
 *
 * Pocket TTS by Kyutai (weights CC BY 4.0, https://huggingface.co/kyutai/pocket-tts), converted to ONNX by KevinAHM.
 * One change is made: the main model's cache is 512 steps, not 1000. BECOME speaks in short stretches that never need
 * more; the sound is the same to the byte, and each step moves half as much memory.
 *
 * The files end in .db because Expo's bundler carries that extension as it is, and has no setting for others here.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const FROM = "https://huggingface.co/KevinAHM/pocket-tts-onnx/resolve/58a6d00cf13d239b6748cb0769f35c580a8f606c/onnx/english_2026-04/";
const to = process.argv[2] ?? join(import.meta.dirname, "../native/assets/voice");
const FILES = [
  { name: "encoder.db", from: "mimi_encoder_int8.onnx", sha: "abb46f1ad0b83c3840fe38c3652ab0eda7d1d97a63f1953bbbff5d04d8f4c855" },
  { name: "words.db", from: "text_conditioner_int8.onnx", sha: "24c0642bff11a4e1435c004d0c2aa6c68e093fadfa35f0f0dba849ac67f25ac3" },
  { name: "main.db", from: "flow_lm_main_int8.onnx", sha: "f9bd8106b79a0192c1c43399ab938fb24900a95c1c599870d75a884e99000116", change: shorter, becomes: "6f05f9db2aabcf78b90b6308ac44649a6c416c7ccaf1f5c40f518f46b5896821" },
  { name: "flow.db", from: "flow_lm_flow_int8.onnx", sha: "3dd781ee5abee9e195320bf0106bebd6372a852b3b36352524ee78b40554635d" },
  { name: "decoder.db", from: "mimi_decoder_int8.onnx", sha: "3630450a3297a101792a6ac66619ebc70ab916b265e6220c2afaef8b1673f925" },
  { name: "tokenizer.db", from: "tokenizer.model", sha: "d461765ae179566678c93091c5fa6f2984c31bbe990bf1aa62d92c64d91bc3f6" },
  { name: "begin.db", from: "bos_before_voice.npy", sha: "f46edf4f7007b7ba4ea58831f49d003e59e167b4641c44bb3addfe9231a780b1" },
];
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** In the model's own encoding, a dimension of 1000 is 0A 03 08 E8 07; 512 is 0A 03 08 80 04. Only its caches have one. */
function shorter(bytes) {
  const out = Buffer.from(bytes), old = Buffer.from([0x0a, 0x03, 0x08, 0xe8, 0x07]);
  for (let at = out.indexOf(old); at >= 0; at = out.indexOf(old, at + 5)) { out[at + 3] = 0x80; out[at + 4] = 0x04; }
  return out;
}
mkdirSync(to, { recursive: true });
await Promise.all(FILES.map(async ({ name, from, sha, change, becomes }) => {
  const path = join(to, name), want = becomes ?? sha;
  if (existsSync(path) && digest(readFileSync(path)) === want) return;
  const answer = await fetch(FROM + from);
  if (!answer.ok) throw new Error(`${from}: ${answer.status}. The voice model could not be downloaded.`);
  const got = Buffer.from(await answer.arrayBuffer());
  if (digest(got) !== sha) throw new Error(`${from} is not the file this app was tested with.`);
  const bytes = change ? change(got) : got;
  if (digest(bytes) !== want) throw new Error(`${name} did not come out as expected.`);
  writeFileSync(`${path}.part`, bytes); renameSync(`${path}.part`, path);
  console.log(`voice model: ${name}, ${(bytes.length / 1e6).toFixed(1)} MB`);
}));
