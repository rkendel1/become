/**
 * expo-audio for the extension. Playback is expo-audio's own web player; only the recorder is replaced.
 *
 * Playback: BECOME hands the player `file://` addresses of its own files. A browser cannot play those, so they are
 * turned into `blob:` addresses of the same bytes (file-system.ts), here at the boundary.
 *
 * Recording: expo-audio's web recorder makes compressed WebM. The studio (shared/audio.ts) mixes 16-bit mono WAV at
 * 32 kHz, as the iPhone records it, so this recorder captures PCM from the microphone with an AudioWorklet
 * (pcm-capture.js, a file of the extension) and writes WAV into BECOME's Documents folder while it records, under the
 * name the app chose. A recording cut off by a closed page is still there and still readable, as on the phone.
 */
import { useEffect, useRef } from "react";
import * as Real from "expo-audio";
import type { AudioPlayer, AudioSource, RecordingOptions } from "expo-audio";
import { wavHeader } from "../../shared/audio";
import { File, FileHandle, flushSoon, Paths, readBytes } from "./file-system";

export * from "expo-audio";

// ---- playback -------------------------------------------------------------------------------------------------------
const blobs = new WeakMap<object, string>();
function forBrowser(owner: object, source: AudioSource | string | null | undefined) {
  const uri = typeof source === "string" ? source : source && typeof source === "object" && "uri" in source ? source.uri : undefined;
  if (!uri?.startsWith("file://")) return source ?? null;
  const old = blobs.get(owner); if (old) URL.revokeObjectURL(old);
  const url = URL.createObjectURL(new Blob([readBytes(uri) as BlobPart], { type: uri.endsWith(".wav") ? "audio/wav" : "application/octet-stream" }));
  blobs.set(owner, url);
  return { uri: url };
}
const ART = new WeakMap<object, string>();
function adapt(player: AudioPlayer) {
  const p = player as AudioPlayer & { __become?: true };
  if (p.__become) return player;
  p.__become = true;
  const replace = player.replace.bind(player), lock = player.setActiveForLockScreen.bind(player);
  player.replace = (source) => replace(forBrowser(player, source) as AudioSource);
  player.setActiveForLockScreen = (active, metadata, options) => {
    const art = metadata?.artworkUrl;
    if (art?.startsWith("file://")) { const o = ART.get(player); if (o) URL.revokeObjectURL(o); const u = URL.createObjectURL(new Blob([readBytes(art) as BlobPart], { type: "image/png" })); ART.set(player, u); metadata = { ...metadata, artworkUrl: u }; }
    lock(active, metadata, options);
  };
  return player;
}
export function createAudioPlayer(source: AudioSource = null, options?: Parameters<typeof Real.createAudioPlayer>[1]) {
  const key = {};
  return adapt(Real.createAudioPlayer(forBrowser(key, source) as AudioSource, options));
}
export function useAudioPlayer(source: AudioSource = null, options?: Parameters<typeof Real.useAudioPlayer>[1]) {
  const key = useRef({}).current;
  return adapt(Real.useAudioPlayer(source === null ? null : (forBrowser(key, source) as AudioSource), options));
}

// ---- recording ------------------------------------------------------------------------------------------------------
type Input = { type: string; name: string; uid: string };
let stream: MediaStream | null = null;
async function microphone(deviceId?: string) {
  return navigator.mediaDevices.getUserMedia({ audio: { ...(deviceId ? { deviceId: { exact: deviceId } } : {}), channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
}
const permission = (granted: boolean) => ({ granted, canAskAgain: !granted, expires: "never" as const, status: (granted ? "granted" : "denied") as Real.PermissionStatus });
/** Asks the browser for the microphone. In an extension's side panel or popup Chrome may refuse without asking. */
export async function requestRecordingPermissionsAsync() {
  try { const s = await microphone(); for (const t of s.getTracks()) t.stop(); return permission(true); } catch { return permission(false); }
}
export async function getRecordingPermissionsAsync() {
  try { const p = await navigator.permissions.query({ name: "microphone" as PermissionName }); return permission(p.state === "granted"); } catch { return permission(false); }
}

let nextId = 1;
class WavRecorder {
  id = `become-recorder-${nextId++}`;
  uri: string | null = null;
  isRecording = false;
  currentTime = 0;
  #rate: number;
  #device: string | undefined;
  #inputs: Input[] = [];
  #context: AudioContext | null = null;
  #node: AudioWorkletNode | null = null;
  #handle: FileHandle | null = null;
  #file: File | null = null;
  #samples = 0;
  #level = -160;
  constructor(options: RecordingOptions) { this.#rate = options.sampleRate ?? 32_000; }
  getStatus() {
    return { id: this.id, canRecord: Boolean(this.#node), isRecording: this.isRecording, durationMillis: (this.#samples / this.#rate) * 1000, mediaServicesDidReset: false, metering: this.#level, url: this.uri };
  }
  getAvailableInputs() { return this.#inputs; }
  getCurrentInput() { return this.#inputs.find((i) => i.uid === this.#device) ?? this.#inputs[0] ?? null; }
  setInput(uid: string) { this.#device = uid; }
  async prepareToRecordAsync(options: Partial<RecordingOptions> & { fileName?: string } = {}) {
    await this.#release();
    stream = await microphone(this.#device);
    this.#inputs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput").map((d) => ({ uid: d.deviceId, name: d.label || "Microphone", type: /built-?in|internal/i.test(d.label) ? "builtInMic" : "external" }));
    this.#context = new AudioContext({ sampleRate: this.#rate });
    await this.#context.audioWorklet.addModule("/pcm-capture.js");
    const source = this.#context.createMediaStreamSource(stream);
    this.#node = new AudioWorkletNode(this.#context, "pcm-capture", { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1 });
    this.#node.port.onmessage = (e: MessageEvent<Float32Array>) => this.#take(e.data);
    source.connect(this.#node);
    await this.#context.suspend();
    this.#file = new File(Paths.document, `${options.fileName ?? `recording-${Date.now()}`}.wav`);
    this.#file.create({ overwrite: true });
    this.#handle = this.#file.open();
    this.#handle.writeBytesSync(wavHeader(0, this.#rate)); // a length of 0 means "to the end" (shared/audio.ts readWav)
    this.#samples = 0; this.uri = null;
  }
  #take(chunk: Float32Array) {
    if (!this.isRecording || !this.#handle) return;
    const pcm = new Int16Array(chunk.length);
    let sum = 0;
    for (let i = 0; i < chunk.length; i++) { const v = Math.max(-1, Math.min(1, chunk[i]!)); pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff; sum += v * v; }
    this.#handle.offset = 44 + this.#samples * 2;
    this.#handle.writeBytesSync(new Uint8Array(pcm.buffer));
    this.#samples += pcm.length;
    this.#level = 10 * Math.log10(sum / chunk.length || 1e-16);
    this.currentTime = this.#samples / this.#rate;
    flushSoon();
  }
  record() { if (!this.#context) throw new Error("The recorder was not prepared."); this.isRecording = true; void this.#context.resume(); }
  pause() { this.isRecording = false; void this.#context?.suspend(); }
  async stop() {
    this.isRecording = false;
    if (this.#handle && this.#file) {
      this.#handle.offset = 0;
      this.#handle.writeBytesSync(wavHeader(this.#samples, this.#rate));
      this.#handle.close();
      this.uri = this.#file.uri;
      flushSoon();
    }
    this.#handle = null;
    await this.#release();
  }
  async #release() {
    this.#node?.disconnect(); this.#node = null;
    if (this.#context) await this.#context.close().catch(() => undefined);
    this.#context = null;
    if (stream) for (const t of stream.getTracks()) t.stop();
    stream = null;
  }
  addListener() { return { remove() {} }; }
  release() { void this.#release(); }
}
export function useAudioRecorder(options: RecordingOptions) {
  const recorder = useRef<WavRecorder | null>(null);
  recorder.current ??= new WavRecorder(options);
  useEffect(() => () => recorder.current?.release(), []);
  return recorder.current as unknown as Real.AudioRecorder;
}
