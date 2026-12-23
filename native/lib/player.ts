/** One player for the whole app: it goes on when the screen locks, and the lock screen controls it. */
import { useSyncExternalStore } from "react";
import { Asset } from "expo-asset";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from "expo-audio";
import type { Session } from "../../shared/model";
import { audioFile, db } from "./db";

export interface Playing { session: Session | null; playing: boolean; at: number; seconds: number; rate: number; volume: number; /** When the sleep timer ends, or "end" for the end of this recording. */ sleep: number | "end" | null; finished: boolean; error: string | null; queue: string[] }
const idle: Playing = { session: null, playing: false, at: 0, seconds: 0, rate: 1, volume: 1, sleep: null, finished: false, error: null, queue: [] };
let now = idle;
let player: AudioPlayer | null = null;
let playId: string | null = null;
let heard = 0, saved = 0, last = 0;
const listeners = new Set<() => void>();
const set = (change: Partial<Playing>) => { now = { ...now, ...change }; for (const l of listeners) l(); };
export const usePlaying = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => now);
export const RATES = [0.75, 0.9, 1, 1.15, 1.3];

/** Remember what was listened to. A play is recorded once ten seconds have been heard, then kept up to date. */
async function note(completed = false) {
  const session = now.session;
  if (!session || (heard < 10 && !completed) || (heard === saved && !completed)) return;
  const seconds = Math.round(heard); saved = heard;
  try {
    if (playId && db().get("play", playId)) await db().patch("play", playId, { seconds, ...(completed ? { completed } : {}) });
    else if (db().get("session", session.id)) playId = (await db().add("play", { sessionId: session.id, seconds, completed })).id;
  } catch { /* listening matters more than its log */ }
}
function update(status: AudioStatus) {
  if (!now.session) return;
  const t = Date.now();
  if (status.playing && last && t - last < 3000) heard += (t - last) / 1000;
  last = status.playing ? t : 0;
  if (status.didJustFinish) return void ended();
  let sleep = now.sleep;
  if (typeof sleep === "number" && player) {
    const left = sleep - t;
    if (left <= 0) { player.pause(); player.volume = now.volume; sleep = null; }
    else if (left < 12_000 && status.playing) player.volume = now.volume * (left / 12_000);
  }
  const playing = status.playing;
  if (now.playing && !playing) void note(); else if (heard - saved > 20) void note();
  set({ playing, at: status.currentTime, seconds: status.duration || now.session.seconds, sleep, ...(playing ? { finished: false } : {}), error: status.error });
}
async function ended() {
  await note(true);
  const next = now.sleep === "end" ? undefined : now.queue[0], session = db().get("session", next);
  if (session) return void play(session, now.queue.slice(1));
  await player?.seekTo(0);
  set({ playing: false, at: 0, finished: true, sleep: null });
}
export async function play(session: Session, queue: string[] = []) {
  await note();
  const file = audioFile(session.file);
  if (!file.exists) return set({ ...idle, session, error: "This recording’s file is missing from your iPhone." });
  await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, allowsRecording: false, interruptionMode: "doNotMix" });
  if (!player) { player = createAudioPlayer(null, { updateInterval: 500 }); player.addListener("playbackStatusUpdate", update); }
  playId = null; heard = saved = last = 0;
  set({ session, queue, at: 0, seconds: session.seconds, finished: false, error: null, playing: true });
  player.replace({ uri: file.uri });
  player.volume = now.volume;
  player.setPlaybackRate(now.rate, "high");
  player.play();
  const icon = Asset.fromModule(require("../assets/icon.png"));
  await icon.downloadAsync().catch(() => undefined);
  player.setActiveForLockScreen(true, { title: session.title, artist: db().get("identity", session.identityId)?.name ?? "In your own voice", albumTitle: "BECOME", ...(icon.localUri ? { artworkUrl: icon.localUri } : {}) }, { showSeekBackward: true, showSeekForward: true, seekBackwardIntervalSeconds: 15, seekForwardIntervalSeconds: 15 });
}
export function toggle() { if (!player || !now.session) return; if (now.playing) player.pause(); else { player.setPlaybackRate(now.rate, "high"); player.play(); } }
export function seek(to: number) { const at = Math.max(0, Math.min(now.seconds - 0.2, to)); set({ at, finished: false }); void player?.seekTo(at); }
export function setRate(rate: number) { set({ rate }); player?.setPlaybackRate(rate, "high"); }
export function setVolume(volume: number) { set({ volume }); if (player) player.volume = volume; }
export function setSleep(minutes: number | "end" | null) { if (player) player.volume = now.volume; set({ sleep: typeof minutes === "number" ? Date.now() + minutes * 60_000 : minutes }); }
export const pause = () => player?.pause();
/** Stop and let go of the file, before it is replaced or deleted. */
export async function stop(onlyIf?: (s: Session) => boolean) {
  if (!now.session || (onlyIf && !onlyIf(now.session))) return;
  player?.pause(); await note(); player?.clearLockScreenControls(); player?.replace(null);
  set({ ...idle, rate: now.rate, volume: now.volume });
}
