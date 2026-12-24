/** Recording and mixing: shared/audio.ts over the phone's files and microphone. */
import { Asset } from "expo-asset";
import { AudioModule, IOSOutputFormat, requestRecordingPermissionsAsync, setAudioModeAsync, type AudioRecorder, type RecordingOptions } from "expo-audio";
import { File, FileMode, Paths } from "expo-file-system";
import { layout, listen, RATE, readWav, render, type Source } from "../../shared/audio";
import type { AmbienceId, Mix, Take } from "../../shared/model";
import type { New } from "../../shared/store";
import { audioFile, db, DRAFT_PREFIX, newId } from "./db";

const SOUNDS: Record<Exclude<AmbienceId, "none">, number> = {
  still: require("../assets/ambience/still.wav"), air: require("../assets/ambience/air.wav"), shore: require("../assets/ambience/shore.wav"),
  rain: require("../assets/ambience/rain.wav"), low: require("../assets/ambience/low.wav"),
};
export async function ambienceUri(id: AmbienceId) {
  if (id === "none") return null;
  const asset = Asset.fromModule(SOUNDS[id]);
  await asset.downloadAsync(); // bundled: this only makes sure of a local path
  return asset.localUri ?? asset.uri;
}

function reading(file: File): Source & { close(): void } {
  const handle = file.open(FileMode.ReadOnly);
  return { size: file.size, read(offset, length) { handle.offset = offset; return handle.readBytesSync(length); }, close: () => handle.close() };
}

export const RECORDING: RecordingOptions = {
  extension: ".wav", sampleRate: RATE, numberOfChannels: 1, bitRate: RATE * 16, isMeteringEnabled: true, directory: "document",
  ios: { outputFormat: IOSOutputFormat.LINEARPCM, audioQuality: 127, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
  android: { outputFormat: "default", audioEncoder: "default" }, web: {},
};
export async function readyToRecord(recorder: AudioRecorder, prefix = DRAFT_PREFIX) {
  const { granted } = await requestRecordingPermissionsAsync();
  if (!granted) return false;
  await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldPlayInBackground: false, interruptionMode: "doNotMix" });
  await recorder.prepareToRecordAsync({ ...RECORDING, fileName: `${prefix}${Date.now()}` });
  // The phone's own microphone: a Bluetooth headset's call microphone would make the voice sound like a phone call.
  const own = recorder.getAvailableInputs().find((i) => /built-?in/i.test(i.type) || /iphone/i.test(i.name));
  if (own) recorder.setInput(own.uid);
  return true;
}
export const doneRecording = () => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: "doNotMix" });

/** Measure a finished recording and move it into the app's audio folder. */
export async function measure(uri: string) {
  const from = new File(uri), source = reading(from);
  try { const wav = readWav(source); return { ...(await listen(source, wav)), seconds: wav.seconds }; } finally { source.close(); }
}
export async function keepTake(uri: string, levels: Awaited<ReturnType<typeof measure>>, take: Pick<Take, "scriptId" | "paragraph" | "name">) {
  const file = `${newId()}.wav`, from = new File(uri);
  from.moveSync(audioFile(file));
  try { return await db().add("take", { ...take, file, seconds: levels.seconds, start: 0, end: levels.seconds, gain: levels.gain, peaks: levels.peaks }); }
  catch (error) { audioFile(file).delete(); throw error; }
}

/** Keep a time in front of the mirror, with its sound when there is any. */
export async function keepPractice(practice: Omit<New<"practice">, "file" | "spoken" | "pace" | "peaks">, sound: { uri: string; levels: Awaited<ReturnType<typeof measure>>; pace: number | null } | null) {
  if (!sound) return db().add("practice", { ...practice, file: null, spoken: null, pace: null, peaks: [] });
  const file = `${newId()}.wav`;
  new File(sound.uri).moveSync(audioFile(file));
  try { return await db().add("practice", { ...practice, file, spoken: sound.levels.spoken, pace: sound.pace, peaks: sound.levels.peaks }); }
  catch (error) { audioFile(file).delete(); throw error; }
}

const clips = (takes: Take[]) => takes.map((t) => ({ start: t.start, end: t.end, gain: t.gain }));
export const mixSeconds = (takes: Take[], mix: Mix) => (takes.length ? layout(clips(takes), mix, mix.ambience !== "none").seconds : 0);

/** Makes one finished file. Written under a new name, so a failure or a cancel leaves the old recording as it was. */
export async function produce(takes: Take[], mix: Mix, progress: (done: number) => void, cancelled: () => boolean) {
  if (!takes.length) throw new Error("Record something first.");
  const need = mixSeconds(takes, mix) * RATE * 2 + 20_000_000;
  if (Paths.availableDiskSpace < need) throw new Error(`This recording needs about ${Math.ceil(need / 1e6)} MB of free space on your iPhone.`);
  const file = `${newId()}.wav`, target = audioFile(file), sources = takes.map((t) => reading(audioFile(t.file)));
  const bed = await ambienceUri(mix.ambience), background = bed ? reading(new File(bed)) : undefined;
  target.create();
  const out = target.open(FileMode.ReadWrite);
  let open = true;
  try {
    const made = await render({ clips: takes.map((t, i) => ({ source: sources[i]!, start: t.start, end: t.end, gain: t.gain })), ...(background ? { background } : {}), voice: mix.voice, level: mix.background, pause: mix.pause, fade: mix.fade, rounds: mix.rounds },
      { write: (bytes) => out.writeBytesSync(bytes) }, progress, cancelled);
    out.close(); open = false;
    return { file, ...made };
  } catch (error) { if (open) out.close(); target.delete(); throw error; }
  finally { for (const s of sources) s.close(); background?.close(); }
}
export { AudioModule };

/** One take for each paragraph in order when it was recorded that way, otherwise the latest reading of the whole. */
export function chooseTakes(takes: Take[]) {
  const whole = takes.find((t) => t.paragraph === null), latest = new Map<number, Take>();
  for (const t of takes) if (t.paragraph !== null && !latest.has(t.paragraph)) latest.set(t.paragraph, t);
  const pieces = [...latest.values()].sort((a, b) => a.paragraph! - b.paragraph!);
  return whole && (!pieces.length || whole.created > Math.max(...pieces.map((p) => p.created))) ? [whole] : pieces;
}
