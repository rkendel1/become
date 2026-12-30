import { useEffect, useRef, useState } from "react";
import { AppState, Linking, View } from "react-native";
import { usePreventRemove } from "@react-navigation/native";
import { createAudioPlayer, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState, type AudioPlayer } from "expo-audio";
import { useKeepAwake } from "expo-keep-awake";
import { AMBIENCES, clock, DEFAULT_MIX, generated, paragraphs, type Mix as MixSettings, type Take as TakeDoc } from "../../shared/model";
import { audioFile, db, discardUnfinished, remove, useDoc, useList } from "../lib/db";
import { pause, play, stop } from "../lib/player";
import { chooseTakes, doneRecording, keepTake, measure, ambienceUri, mixSeconds, produce, readyToRecord, RECORDING } from "../lib/studio";
import type { Props } from "../nav";
import { Button, Chips, confirm, done, Field, Group, IconButton, Notice, Range, Row, said, Screen, Section, Text, tick, Voiceprint, Waveform } from "../ui/kit";
import { useTheme } from "../ui/theme";

type Phase = "ready" | "starting" | "recording" | "paused" | "checking" | "review";
const VERDICT = { good: null, quiet: "That came out quiet. BECOME will lift it, but a second try closer to the phone will sound better.", loud: "Some of it was too loud and may crackle. Try again with the phone a little further away.", silent: "BECOME heard nothing. Check that nothing covers the microphone, and try again." };

export function Record({ navigation, route }: Props<"Record">) {
  // A browser may refuse the wake lock (a hidden page, headless): then there is nothing to release when the studio closes.
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });
  const c = useTheme(), script = useDoc("script", route.params.scriptId), parts = paragraphs(script?.body ?? ""), takes = useList("take").filter((t) => t.scriptId === route.params.scriptId);
  const [way, setWay] = useState<"whole" | "parts">(route.params.paragraph == null ? "whole" : "parts"), [index, setIndex] = useState(route.params.paragraph ?? 0);
  const [phase, setPhase] = useState<Phase>("ready"), [problem, fail] = useState(""), [denied, deny] = useState(false), [note, setNote] = useState(""), [bars, setBars] = useState<number[]>([]), [result, setResult] = useState<{ uri: string; levels: Awaited<ReturnType<typeof measure>> } | null>(null);
  const recorder = useAudioRecorder(RECORDING), state = useAudioRecorderState(recorder, 90), preview = useAudioPlayer(null, { updateInterval: 200 }), heard = useAudioPlayerStatus(preview), live = useRef(phase), quietSince = useRef(0);
  live.current = phase;
  const text = way === "whole" ? parts.join("\n\n") : parts[index] ?? "", busy = phase === "recording" || phase === "paused";

  useEffect(() => { pause(); return () => { void doneRecording().catch(() => undefined); }; }, []);
  useEffect(() => { if (phase === "recording") setBars((b) => [...b.slice(-63), Math.max(0.04, Math.min(1, ((state.metering ?? -60) + 55) / 50))]); }, [state.durationMillis]);
  // A call, an alarm or another app can stop the recorder. What was said is on disk; say so and offer to go on.
  useEffect(() => {
    if (phase !== "recording" || state.isRecording) { quietSince.current = 0; return; }
    quietSince.current ||= Date.now();
    if (Date.now() - quietSince.current > 700) { recorder.pause(); setPhase("paused"); setNote("Recording was interrupted. What you had said is kept. Resume when you are ready."); }
  }, [state, phase]);
  useEffect(() => { const s = AppState.addEventListener("change", (next) => { if (next === "background" && live.current === "recording") { recorder.pause(); setPhase("paused"); setNote("Paused when you left BECOME. What you had said is kept."); } }); return () => s.remove(); }, [recorder]);

  const start = async () => {
    fail(""); setNote(""); setPhase("starting"); setBars([]); preview.pause();
    try {
      await db().set("recording", `${route.params.scriptId}${way === "parts" ? `:${index}` : ""}`);
      if (!(await readyToRecord(recorder))) { deny(true); setPhase("ready"); return; }
      deny(false); recorder.record(); tick(); setPhase("recording");
    } catch (e) { fail(`BECOME could not start recording. ${said(e)}`); setPhase("ready"); }
  };
  const resume = () => { try { recorder.record(); setNote(""); tick(); setPhase("recording"); } catch (e) { fail(said(e)); } };
  const hold = () => { recorder.pause(); tick(); setPhase("paused"); };
  const finish = async () => {
    setPhase("checking");
    try {
      await recorder.stop(); await doneRecording();
      if (!recorder.uri) throw new Error("The recording could not be found.");
      const levels = await measure(recorder.uri);
      setResult({ uri: recorder.uri, levels }); preview.replace({ uri: recorder.uri }); setPhase("review");
    } catch (e) { fail(said(e)); setPhase("ready"); }
  };
  const again = () => { preview.pause(); preview.replace(null); setResult(null); discardUnfinished(); setBars([]); setPhase("ready"); };
  const [leaving, leave] = useState<null | (() => void)>(null);
  useEffect(() => { leaving?.(); }, [leaving]);
  const keep = async () => {
    if (!result || !script) return;
    preview.pause(); preview.replace(null);
    try {
      const paragraph = way === "whole" ? null : index;
      await keepTake(result.uri, result.levels, { scriptId: script.id, paragraph, name: paragraph === null ? `Reading ${takes.filter((t) => t.paragraph === null).length + 1}` : parts[index]!.split(" ").slice(0, 5).join(" ") });
      await db().set("recording", null); done(); setResult(null); setBars([]); setPhase("ready");
      if (way === "parts" && index < parts.length - 1) setIndex(index + 1); else leave(() => () => navigation.replace("Mix", { scriptId: script.id }));
    } catch (e) { fail(said(e)); }
  };
  usePreventRemove(phase === "recording" || phase === "paused" || phase === "review", ({ data }) => confirm("Leave without keeping this?", "The recording you just made will be deleted.", "Delete it", async () => { if (live.current !== "review") await recorder.stop(); preview.pause(); discardUnfinished(); setPhase("ready"); leave(() => () => navigation.dispatch(data.action)); }));

  if (!script) return <Screen><Text tone="soft">This script was deleted.</Text></Screen>;
  const verdict = result ? VERDICT[result.levels.verdict] : null;
  return (
    <Screen footer={<View style={{ gap: 14 }}>
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      {denied ? <><Notice tone="danger">BECOME cannot use the microphone. You can allow it in Settings.</Notice><Button kind="secondary" title="Open Settings" onPress={() => Linking.openSettings()} /></> : null}
      {note ? <Notice tone="voice" icon="pause.circle">{note}</Notice> : null}
      {phase === "review" && result ? <>
        <Waveform peaks={result.levels.peaks} at={heard.duration ? heard.currentTime / heard.duration : 0} />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 14 }}><IconButton testID="preview" icon={heard.playing ? "pause.circle.fill" : "play.circle.fill"} size={48} color={c.voice} label={heard.playing ? "Pause" : "Listen to it"} onPress={async () => { if (heard.playing) preview.pause(); else { if (heard.didJustFinish || heard.currentTime >= heard.duration - 0.1) await preview.seekTo(0); preview.play(); } }} /><Text style={{ fontVariant: ["tabular-nums"] }}>{clock(result.levels.seconds)}</Text></View>
        {verdict ? <Notice tone="voice" icon="ear">{verdict}</Notice> : null}
        <Button testID="keep" title={way === "parts" && index < parts.length - 1 ? "Keep and go on" : "Keep it"} disabled={result.levels.verdict === "silent"} onPress={keep} /><Button testID="again" kind="quiet" title="Record it again" onPress={again} />
      </> : <>
        {busy || phase === "checking" ? <View style={{ gap: 4 }}><Waveform peaks={[...new Array<number>(Math.max(0, 64 - bars.length)).fill(0.04), ...bars]} height={54} /><Text testID="timer" accessibilityLabel={`${phase === "paused" ? "Paused at" : "Recording,"} ${clock(state.durationMillis / 1000)}`} size="title" style={{ textAlign: "center", fontVariant: ["tabular-nums"] }}>{clock(state.durationMillis / 1000)}</Text></View> : null}
        {busy ? <View style={{ flexDirection: "row", gap: 12 }}><View style={{ flex: 1 }}><Button testID="pause" kind="secondary" icon={phase === "paused" ? "mic.fill" : "pause.fill"} title={phase === "paused" ? "Resume" : "Pause"} onPress={phase === "paused" ? resume : hold} /></View><View style={{ flex: 1 }}><Button testID="finish" icon="checkmark" title="Done" onPress={finish} /></View></View>
          : <Button testID="start-recording" kind="voice" icon="mic.fill" title={phase === "checking" ? "Checking your recording" : "Record"} busy={phase === "starting" || phase === "checking"} onPress={start} />}
      </>}
    </View>}>
      {parts.length > 1 && !busy && phase !== "review" ? <Chips label="How to record" value={way} onChange={(w) => { setWay(w); setIndex(0); }} options={[{ id: "whole", name: "All at once" }, { id: "parts", name: "One paragraph at a time" }]} /> : null}
      {way === "parts" ? <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><IconButton icon="chevron.left" label="Previous paragraph" disabled={!index || phase !== "ready"} onPress={() => setIndex(index - 1)} /><Text size="note" tone="soft">{`${index + 1} of ${parts.length}${takes.some((t) => t.paragraph === index) ? ", recorded" : ""}`}</Text><IconButton icon="chevron.right" label="Next paragraph" disabled={index >= parts.length - 1 || phase !== "ready"} onPress={() => setIndex(index + 1)} /></View> : null}
      <Text testID="reading" size="read">{text}</Text>
      {phase === "ready" ? <Text size="small" tone="soft">Find a quiet place. Hold the phone about a hand’s length away. Speak as you would to someone you trust; a stumble is fine.</Text> : null}
    </Screen>
  );
}

export function Take({ navigation, route }: Props<"Take">) {
  const take = useDoc("take", route.params.id);
  return take ? <Trim key={take.id} take={take} navigation={navigation} /> : <Screen><Text tone="soft">This recording was deleted.</Text></Screen>;
}
function Trim({ take, navigation }: { take: TakeDoc; navigation: Props<"Take">["navigation"] }) {
  const c = useTheme(), file = audioFile(take.file), player = useAudioPlayer(file.exists ? { uri: file.uri } : null, { updateInterval: 100 }), status = useAudioPlayerStatus(player), [name, setName] = useState(take.name), [start, setStart] = useState(take.start), [end, setEnd] = useState(take.end), [problem, fail] = useState(file.exists ? "" : "This recording’s file is missing from your iPhone."), used = useList("session").some((s) => s.takeIds.includes(take.id));
  useEffect(() => { pause(); }, []);
  useEffect(() => { if (status.playing && status.currentTime >= end) { player.pause(); void player.seekTo(start); } }, [status.currentTime]);
  const save = async () => { try { await db().patch("take", take.id, { name: name.trim() || take.name, start, end }); navigation.goBack(); } catch (e) { fail(said(e)); } };
  return (
    <Screen footer={<Button testID="save-take" title="Save" onPress={save} />}>
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      {generated(take) ? <Notice icon="waveform">Said by your AI voice, not recorded.</Notice> : null}
      <Field label="Name" value={name} onChangeText={setName} maxLength={60} returnKeyType="done" />
      <View style={{ gap: 12, marginTop: 10 }}>
        <Waveform peaks={take.peaks} height={90} from={start / take.seconds} to={end / take.seconds} at={status.currentTime / take.seconds} />
        <View style={{ alignItems: "center" }}><IconButton icon={status.playing ? "pause.circle.fill" : "play.circle.fill"} size={48} color={c.voice} label={status.playing ? "Pause" : "Listen"} onPress={async () => { if (status.playing) return player.pause(); if (status.currentTime < start || status.currentTime >= end - 0.05) await player.seekTo(start); player.play(); }} /><Text size="note" tone="soft">{clock(end - start)}</Text></View>
      </View>
      <Section title="Trim"><Range testID="trim-start" label="Begin at" value={start} max={take.seconds} onChange={(v) => setStart(Math.max(0, Math.min(v, end - 0.5)))} onDone={(v) => { void player.seekTo(Math.max(0, Math.min(v, end - 0.5))); }} show={(v) => `${v.toFixed(1)} s`} tint={c.line} /><Range testID="trim-end" label="End at" value={end} max={take.seconds} onChange={(v) => setEnd(Math.min(take.seconds, Math.max(v, start + 0.5)))} show={(v) => `${v.toFixed(1)} s`} tint={c.voice} /><Text size="small" tone="soft">{`The full recording is always kept, so you can change this later.${used ? " Finished recordings already made from it stay as they are until you mix them again." : ""}`}</Text></Section>
      <Group><Row icon="mic" title="Record this part again" onPress={() => navigation.replace("Record", { scriptId: take.scriptId, paragraph: take.paragraph })} /><Row icon="trash" tone="danger" title="Delete recording" chevron={false} onPress={() => confirm("Delete this recording?", used ? "Finished recordings made from it still play, but can no longer be mixed again with it." : "This cannot be undone.", "Delete", async () => { player.replace(null); await remove("take", take.id); navigation.goBack(); })} /></Group>
    </Screen>
  );
}

export function Mix({ navigation, route }: Props<"Mix">) {
  const c = useTheme(), script = useDoc("script", route.params.scriptId), takes = useList("take").filter((t) => t.scriptId === route.params.scriptId), session = useDoc("session", route.params.sessionId);
  const [title, setTitle] = useState(session?.title ?? script?.title ?? "My recording"), [mix, setMix] = useState<MixSettings>(session?.mix ?? DEFAULT_MIX), [ids, setIds] = useState<string[]>(() => { const kept = session?.takeIds.filter((id) => takes.some((t) => t.id === id)); if (kept?.length) return kept; const given = route.params.takeIds?.filter((id) => takes.some((t) => t.id === id)); return given?.length ? given : chooseTakes(takes).map((t) => t.id); });
  const [making, setMaking] = useState<number | null>(null), [problem, fail] = useState(""), [playing, setPlaying] = useState(false), cancel = useRef(false), players = useRef<AudioPlayer[]>([]);
  const chosen = ids.map((id) => takes.find((t) => t.id === id)).filter((t): t is TakeDoc => Boolean(t)), seconds = mixSeconds(chosen, mix), change = (m: Partial<MixSettings>) => setMix((old) => ({ ...old, ...m })), percent = (v: number) => `${Math.round(v * 100)}%`;
  const quiet = () => { for (const p of players.current) p.remove(); players.current = []; setPlaying(false); };
  const balance = (m: MixSettings) => { const [voice, bed] = players.current, gain = (chosen[0]?.gain ?? 1) * m.voice, top = Math.max(1, gain); if (voice) voice.volume = gain / top; if (bed) bed.volume = m.background / top; };
  useEffect(() => { pause(); return () => { cancel.current = true; for (const p of players.current) p.remove(); players.current = []; }; }, []);
  useEffect(() => balance(mix), [mix.voice, mix.background]);
  useEffect(quiet, [mix.ambience]);
  const tryIt = async () => {
    if (playing) return quiet();
    const first = chosen[0]; if (!first) return;
    try {
      const bed = await ambienceUri(mix.ambience), voice = createAudioPlayer({ uri: audioFile(first.file).uri }, { updateInterval: 200 });
      players.current = [voice]; voice.addListener("playbackStatusUpdate", (s) => { if (s.didJustFinish || s.currentTime >= first.end) quiet(); });
      if (bed) { const b = createAudioPlayer({ uri: bed }); b.loop = true; players.current.push(b); }
      balance(mix); setPlaying(true); await voice.seekTo(first.start); for (const p of players.current) p.play();
    } catch (e) { quiet(); fail(said(e)); }
  };
  const make = async () => {
    if (!script) return;
    quiet(); fail(""); cancel.current = false; setMaking(0);
    let file = "";
    try {
      const made = await produce(chosen, mix, setMaking, () => cancel.current); file = made.file;
      const fields = { title: title.trim() || script.title, scriptId: script.id, identityId: script.identityId, takeIds: chosen.map((t) => t.id), mix, generated: chosen.some(generated), file, seconds: made.seconds, peaks: made.peaks };
      if (session) await stop((s) => s.id === session.id);
      const kept = session ? await db().patch("session", session.id, fields) : await db().add("session", { ...fields, favorite: false });
      if (session) { const old = audioFile(session.file); if (old.exists) old.delete(); }
      done(); setMaking(null); void play(kept); leave(true);
    } catch (e) { if (file && audioFile(file).exists && !db().files().has(file)) audioFile(file).delete(); setMaking(null); if (!cancel.current) fail(said(e)); }
  };
  const [left, leave] = useState(false);
  useEffect(() => { if (left) { navigation.popToTop(); navigation.navigate("Player"); } }, [left]);
  usePreventRemove(making !== null, () => undefined);
  if (!script) return <Screen><Text tone="soft">This script was deleted.</Text></Screen>;
  if (making !== null) return <Screen scroll={false} style={{ alignItems: "center", justifyContent: "center", gap: 24 }}><Voiceprint size={220} peaks={chosen.flatMap((t) => t.peaks)} at={making} /><Text size="title" accessibilityLiveRegion="polite">Making your recording</Text><Text tone="soft" style={{ fontVariant: ["tabular-nums"] }}>{percent(making)}</Text><Button kind="quiet" title="Cancel" onPress={() => { cancel.current = true; }} /></Screen>;
  if (!takes.length) return <Screen><Text tone="soft">Record your voice first.</Text><Button title="Record" onPress={() => navigation.replace("Record", { scriptId: script.id })} /></Screen>;
  return (
    <Screen footer={<><Text testID="mix-length" size="note" tone="soft" style={{ textAlign: "center" }}>{`${clock(seconds)} long`}</Text><Button testID="make-recording" kind="voice" title={session ? "Update recording" : "Make recording"} disabled={!chosen.length} onPress={make} /></>}>
      <Field label="Title" value={title} onChangeText={setTitle} maxLength={80} returnKeyType="done" />
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      <Section title="Behind your voice"><Chips label="Background" value={mix.ambience} onChange={(ambience) => change({ ambience })} options={AMBIENCES} /><Text size="small" tone="soft">{AMBIENCES.find((a) => a.id === mix.ambience)!.kind}</Text></Section>
      <Section title="Balance" action={playing ? "Stop" : "Try it"} onAction={tryIt}>
        <Range label="Your voice" value={mix.voice} min={0.3} max={1.5} onChange={(voice) => change({ voice })} show={percent} tint={c.voice} />
        {mix.ambience === "none" ? null : <Range label="Background" value={mix.background} onChange={(background) => change({ background })} show={percent} />}
      </Section>
      <Section title="Pacing">
        {mix.ambience === "none" ? null : <Range label="Fade in and out" value={mix.fade} min={1} max={15} step={1} onChange={(fade) => change({ fade })} show={(v) => `${v} s`} />}
        {chosen.length > 1 || mix.rounds > 1 ? <Range label="Pause between parts" value={mix.pause} max={15} step={1} onChange={(pause) => change({ pause })} show={(v) => `${v} s`} /> : null}
        <Text size="note">Times through</Text><Chips label="Times through" value={mix.rounds} onChange={(rounds) => change({ rounds })} options={[1, 2, 3, 4].map((n) => ({ id: n, name: n === 1 ? "Once" : `${n} times` }))} />
      </Section>
      {takes.length > 1 ? <Section title="Voice recordings"><Group>{[...chosen, ...takes.filter((t) => !ids.includes(t.id))].map((t) => { const at = ids.indexOf(t.id); return <Row key={t.id} chevron={false} selected={at >= 0} icon={at >= 0 ? "checkmark.circle.fill" : "circle"} title={t.name} detail={`${clock(t.end - t.start)} · ${t.paragraph === null ? "Whole script" : `Paragraph ${t.paragraph + 1}`}${generated(t) ? " · AI voice" : ""}`} onPress={() => setIds(at >= 0 ? ids.filter((i) => i !== t.id) : [...ids, t.id])} />; })}</Group><Text size="small" tone="soft">They play in this order.</Text></Section> : null}
    </Screen>
  );
}
