/**
 * The studio, in TypeScript: 16-bit mono WAV in, one finished 16-bit mono WAV out. Works in small blocks, so a
 * 45-minute session needs no more memory than a short one, and yields between blocks so the screen stays alive.
 */
export const RATE = 32_000;
const HEADER = 44;
const BLOCK = 16_000;

/** A file read at any position, and a file written in order. expo-file-system on the phone, node:fs in tests. */
export interface Source { size: number; read(offset: number, length: number): Uint8Array }
export interface Sink { write(bytes: Uint8Array): void }
export interface Wav { rate: number; offset: number; bytes: number; seconds: number }

const text = (b: Uint8Array, at: number) => String.fromCharCode(b[at]!, b[at + 1]!, b[at + 2]!, b[at + 3]!);

/**
 * Find the samples. A recording the system cut short (the app was closed, the battery died) has a header that was
 * never finished; its samples are still there, so a missing or impossible length means "to the end of the file".
 */
export function readWav(source: Source): Wav {
  const head = source.read(0, Math.min(source.size, 8192));
  if (head.length < 12 || text(head, 0) !== "RIFF" || text(head, 8) !== "WAVE") throw new Error("This is not a WAV recording.");
  const view = new DataView(head.buffer, head.byteOffset, head.length);
  let rate = 0;
  for (let at = 12; at + 8 <= head.length; ) {
    const id = text(head, at), length = view.getUint32(at + 4, true);
    if (id === "fmt ") {
      if (view.getUint16(at + 10, true) !== 1 || view.getUint16(at + 22, true) !== 16) throw new Error("This recording is not 16-bit mono.");
      rate = view.getUint32(at + 12, true);
    }
    if (id === "data") {
      const offset = at + 8, there = source.size - offset;
      const bytes = (length === 0 || length > there ? there : length) & ~1;
      if (!rate) break;
      return { rate, offset, bytes, seconds: bytes / 2 / rate };
    }
    at += 8 + length + (length & 1);
  }
  throw new Error("This recording has no sound in it.");
}

export function wavHeader(samples: number, rate = RATE) {
  const bytes = new Uint8Array(HEADER), v = new DataView(bytes.buffer), data = samples * 2;
  const put = (at: number, s: string) => { for (let i = 0; i < 4; i++) bytes[at + i] = s.charCodeAt(i); };
  put(0, "RIFF"); v.setUint32(4, 36 + data, true); put(8, "WAVE"); put(12, "fmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, "data"); v.setUint32(40, data, true);
  return bytes;
}
function samples(source: Source, wav: Wav, from: number, count: number) {
  const bytes = source.read(wav.offset + from * 2, count * 2);
  // Copied: an Int16Array needs an even starting address, which a file read does not promise.
  return new Int16Array(bytes.slice(0, bytes.length & ~1).buffer);
}
const rest = () => new Promise<void>((done) => setTimeout(done, 0));

/**
 * How a recording looks, from the energy in each slice. Its average, not its loudest moment: over minutes, every slice
 * has a loud moment, and all recordings would look alike. The quietest slices are drawn low, so the rhythm shows.
 */
function shape(energy: number[]) {
  const levels = energy.map(Math.sqrt), sorted = [...levels].sort((a, b) => a - b), high = sorted.at(-1) || 1, low = Math.min(sorted[Math.floor(sorted.length * 0.05)]!, high * 0.6);
  return levels.map((l) => Math.round((0.06 + 0.94 * Math.max(0, (l - low) / (high - low))) * 100) / 100);
}
/** Windows that hold speech: clearly above both the room and a tenth of the voice, with pauses under 0.6 s counted in. */
function voiced(windows: number[]) {
  const sorted = [...windows].sort((a, b) => a - b), at = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
  const voice = at(0.9), floor = Math.max(0.004, voice * 0.1, Math.min(at(0.05) * 2.5, voice * 0.5));
  let count = 0, last = -Infinity;
  windows.forEach((w, i) => { if (w < floor) return; const gap = i - last - 1; count += 1 + (gap > 0 && gap < 12 ? gap : 0); last = i; });
  return count;
}
export interface Levels { peaks: number[]; gain: number; peak: number; verdict: "good" | "quiet" | "loud" | "silent"; /** Seconds with a voice in them, short breaths included. */ spoken: number }
/** The shape of a recording, and the gain that brings its speech to a comfortable level without clipping. */
export async function listen(source: Source, wav: Wav, bars = 96): Promise<Levels> {
  const total = wav.bytes / 2, windows: number[] = [], heights = new Array<number>(bars).fill(0);
  let peak = 0;
  for (let at = 0; at < total; at += BLOCK) {
    const block = samples(source, wav, at, Math.min(BLOCK, total - at));
    for (let w = 0; w < block.length; w += 1600) {
      let sum = 0, n = 0;
      for (let i = w; i < Math.min(block.length, w + 1600); i++, n++) { const x = block[i]! / 32768; sum += x * x; if (x > peak) peak = x; else if (-x > peak) peak = -x; }
      const rms = Math.sqrt(sum / n), bar = Math.min(bars - 1, Math.floor(((at + w) / total) * bars));
      windows.push(rms); heights[bar]! += sum;
    }
    await rest();
  }
  const spoken = voiced(windows) * (1600 / wav.rate);
  // The loud half of the windows is speech; the rest is breath and room.
  const speech = windows.sort((a, b) => b - a)[Math.floor(windows.length * 0.2)] ?? 0;
  return {
    peak,
    spoken,
    peaks: shape(heights),
    gain: peak < 0.002 ? 1 : Math.max(0.3, Math.min(6, 0.13 / Math.max(speech, 1e-4), 0.9 / peak)),
    verdict: peak < 0.004 ? "silent" : peak >= 0.995 ? "loud" : speech < 0.012 ? "quiet" : "good",
  };
}

export interface Clip { source: Source; start: number; end: number; gain: number }
export interface Plan { clips: Clip[]; background?: Source; voice: number; level: number; pause: number; fade: number; rounds: number }

/** Where everything falls. Pure, so the length shown before mixing is the length produced. */
export function layout(clips: Array<{ start: number; end: number }>, mix: { pause: number; fade: number; rounds: number }, background: boolean) {
  const lead = background ? mix.fade : 0.4, tail = background ? mix.fade + 1 : 0.4;
  const starts: number[] = [];
  let at = lead;
  for (let r = 0; r < mix.rounds; r++) {
    if (r) at += Math.max(mix.pause * 2, 3);
    clips.forEach((clip, i) => { if (i) at += mix.pause; starts.push(at); at += Math.max(0, clip.end - clip.start); });
  }
  return { starts, seconds: at + tail };
}

/** Mix the plan into `sink`. Returns the finished recording's length and shape. */
export async function render(plan: Plan, sink: Sink, progress?: (done: number) => void, cancelled?: () => boolean) {
  const { starts, seconds } = layout(plan.clips, plan, Boolean(plan.background));
  const total = Math.round(seconds * RATE), edge = Math.round(RATE * 0.015), fade = Math.max(1, Math.round(plan.fade * RATE));
  const wavs = plan.clips.map((c) => readWav(c.source));
  for (const w of wavs) if (w.rate !== RATE) throw new Error(`This recording is ${w.rate} Hz; BECOME mixes at ${RATE} Hz.`);
  const events = starts.map((s, i) => {
    const c = i % plan.clips.length, clip = plan.clips[c]!, wav = wavs[c]!, from = Math.round(clip.start * RATE);
    return { at: Math.round(s * RATE), from, length: Math.min(Math.round((clip.end - clip.start) * RATE), wav.bytes / 2 - from), source: clip.source, wav, gain: clip.gain * plan.voice };
  });
  let bed: Int16Array | null = null;
  if (plan.background && plan.level > 0) { const w = readWav(plan.background); bed = samples(plan.background, w, 0, w.bytes / 2); }
  sink.write(wavHeader(total));
  const bars = 96, heights = new Array<number>(bars).fill(0), sum = new Float32Array(BLOCK);
  for (let at = 0; at < total; at += BLOCK) {
    if (cancelled?.()) throw new Error("Cancelled");
    const n = Math.min(BLOCK, total - at);
    sum.fill(0);
    if (bed) for (let i = 0; i < n; i++) {
      const t = at + i, envelope = Math.min(1, t / fade, (total - t) / fade);
      sum[i] = bed[t % bed.length]! * plan.level * envelope;
    }
    for (const e of events) {
      const a = Math.max(at, e.at), b = Math.min(at + n, e.at + e.length);
      if (a >= b) continue;
      const part = samples(e.source, e.wav, e.from + a - e.at, b - a);
      for (let i = 0; i < part.length; i++) {
        const t = a - e.at + i;
        // Fifteen milliseconds at each end: a cut in the middle of a sound would click.
        const ends = Math.min(1, t / edge, (e.length - t) / edge);
        const v = part[i]! * e.gain * ends;
        sum[a - at + i]! += v;
        const bar = Math.floor(((a + i) / total) * bars); heights[bar]! += v * v;
      }
    }
    const out = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      let v = sum[i]!;
      // Above -2 dB, lean into the limit instead of hitting it.
      const m = v < 0 ? -v : v; if (m > 26_000) v = Math.sign(v) * (26_000 + 6_700 * Math.tanh((m - 26_000) / 6_700));
      out[i] = v;
    }
    sink.write(new Uint8Array(out.buffer));
    progress?.((at + n) / total);
    await rest();
  }
  return { seconds: total / RATE, peaks: shape(heights) };
}
