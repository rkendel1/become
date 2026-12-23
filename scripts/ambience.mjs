/** Makes the five background sounds from noise and sine waves: original, and nothing hidden in them. Run: node scripts/ambience.mjs */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RATE, wavHeader } from "../shared/audio.ts";

const out = join(import.meta.dirname, "..", "native", "assets", "ambience");
mkdirSync(out, { recursive: true });
let state = 7;
const noise = () => { state = (Math.imul(state, 1664525) + 1013904223) | 0; return state / 2 ** 31; };
const low = (hz) => { const k = 1 - Math.exp((-2 * Math.PI * hz) / RATE); let y = 0; return (x) => (y += k * (x - y)); };
const tau = 2 * Math.PI;

function make(name, seconds, sound) {
  const n = seconds * RATE, x = 6 * RATE, raw = new Float64Array(n + x);
  for (let i = 0; i < n + x; i++) raw[i] = sound(i / RATE, i);
  // The end is cross-faded into the beginning, so the loop has no seam.
  const loop = raw.slice(0, n);
  for (let i = 0; i < x; i++) { const t = i / x; loop[i] = raw[i] * Math.sqrt(t) + raw[n + i] * Math.sqrt(1 - t); }
  let sum = 0, peak = 0;
  for (const v of loop) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
  const gain = Math.min(0.14 / Math.sqrt(sum / n), 0.7 / peak), pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) pcm[i] = loop[i] * gain * 32767;
  writeFileSync(join(out, `${name}.wav`), Buffer.concat([wavHeader(n), Buffer.from(pcm.buffer)]));
  console.log(name, `${seconds}s`, `rms ${(Math.sqrt(sum / n) * gain).toFixed(3)}`);
}
{ const a = low(90), b = low(260); make("low", 30, () => { const w = noise(); return a(w) * 3 + b(w) * 0.8; }); }
{
  const a = low(420), b = low(1600), c = low(200);
  make("shore", 44, (t) => {
    const w = noise(), wave = (at, len) => { const p = ((t + at) % len) / len; return p < 0.35 ? Math.sin((p / 0.35) * Math.PI / 2) ** 2 : Math.exp(-(p - 0.35) * 4.2); };
    const one = wave(0, 11), two = wave(4.6, 14.7);
    return c(w) * 0.5 + a(w) * (0.25 + 1.1 * one + 0.7 * two) + (b(w) - a(w)) * (0.12 + 0.5 * one * one + 0.3 * two * two);
  });
}
{
  const a = low(2600), b = low(500), d = low(5200); let drop = 0, tone = 0, phase = 0;
  make("rain", 32, () => {
    const w = noise();
    if (noise() > 0.9993) { drop = 0.25 + 0.5 * Math.abs(noise()); tone = 900 + 1600 * Math.abs(noise()); }
    drop *= 0.9972; phase += (tau * tone) / RATE;
    return (a(w) - b(w)) * 0.55 + b(w) * 0.5 + d(Math.sin(phase) * drop) * 0.12;
  });
}
const pad = (freqs, slow) => (t) => freqs.reduce((sum, f, i) => {
  const swell = 0.55 + 0.45 * Math.sin(tau * t * slow * (1 + i * 0.37) + i * 1.7);
  return sum + (swell / (1 + i * 0.35)) * (Math.sin(tau * f * t + i) + 0.35 * Math.sin(tau * f * 1.003 * t) + 0.12 * Math.sin(tau * f * 2 * t + i));
}, 0);
{ const hush = low(300), p = pad([110, 164.81, 220, 277.18], 0.035); make("still", 44, (t) => p(t) + hush(noise()) * 0.6); }
{ const breath = low(700), p = pad([146.83, 220, 293.66, 369.99, 440, 659.26], 0.055); make("air", 40, (t) => p(t) + breath(noise()) * 0.8 * (0.6 + 0.4 * Math.sin(tau * t / 13))); }
