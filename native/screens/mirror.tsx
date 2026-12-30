/** Mirror Mode: the front camera, the words over it, and nothing kept but time, and sound when asked for. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState, Linking, Pressable, ScrollView, Text as RNText, View, type ScrollViewInstance } from "react-native";
import { usePreventRemove } from "@react-navigation/native";
import { useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from "expo-audio";
import { Camera, CameraView, useCameraPermissions } from "expo-camera";
import { useKeepAwake } from "expo-keep-awake";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { clock, type ExerciseId, type Practice as PracticeDoc } from "../../shared/model";
import { words } from "../../shared/compose";
import { EXERCISES, pace, SPEEDS, steps, stepSeconds } from "../../shared/mirror";
import { audioFile, db, discardPractice, PRACTICE_PREFIX, remove, useDoc, useList, useSetting } from "../lib/db";
import { useAllowed } from "../lib/plans";
import { pause as pausePlayer } from "../lib/player";
import { doneRecording, keepPractice, measure, readyToRecord, RECORDING } from "../lib/studio";
import type { Props } from "../nav";
import { Button, Chips, confirm, done, Field, Group, IconButton, Notice, Range, Row, said, Screen, Section, Text, tick, useReducedMotion, Waveform } from "../ui/kit";
import { SERIF, useTheme } from "../ui/theme";

const day = (at: number) => new Date(at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

/** What to practice, as whom, and whether to record sound. */
export function Mirror({ navigation, route }: Props<"Mirror">) {
  const identities = useList("identity"), scripts = useList("script").filter((s) => s.body.trim()), practices = useList("practice"), given = scripts.find((s) => s.id === route.params?.scriptId);
  const [exercise, setExercise] = useState<ExerciseId>("rehearsal"), [who, setWho] = useState(identities.find((i) => i.id === (given ? given.identityId : route.params?.identityId))?.id ?? ""), [scriptId, setScript] = useState(given?.id ?? ""), [about, setAbout] = useState(""), [sound, setSound] = useState(false), [opening, setOpening] = useState(false);
  const guided = useAllowed("mirror.guided"), chosen = EXERCISES.find((e) => e.id === exercise)!, theirs = scripts.filter((s) => s.id === given?.id || (s.identityId ?? "") === who);
  const open = async () => {
    setOpening(true);
    // Asked here, where the reason is on the screen. A "no" is fine: the words work without the camera.
    try { await Camera.requestCameraPermissionsAsync(); } catch { /* the mirror itself says when there is no camera */ }
    setOpening(false);
    navigation.navigate("Mirroring", { exercise, identityId: who || null, scriptId: exercise === "rehearsal" ? scriptId || null : null, about: about.trim(), sound });
  };
  return (
    <Screen footer={<Button testID="open-mirror" icon="person.crop.square" title="Open the mirror" busy={opening} onPress={open} />}>
      <Text size="title">What do you want to practice?</Text>
      <Group>{EXERCISES.map((e) => <Row key={e.id} testID={`exercise-${e.id}`} chevron={false} selected={e.id === exercise} icon={e.id === exercise ? "checkmark.circle.fill" : "circle"} title={e.name} detail={e.id === "rehearsal" || guided ? e.line : `${e.line} · Premium`} onPress={() => { if (e.id !== "rehearsal" && !guided) return navigation.navigate("Plans", { feature: "mirror.guided" }); setExercise(e.id); setAbout(""); }} />)}</Group>
      {chosen.ask ? <Field testID="mirror-about" label={chosen.ask} placeholder={chosen.hint} value={about} onChangeText={setAbout} maxLength={140} returnKeyType="done" /> : null}
      {identities.length ? <Section title="As"><Chips label="As" value={who} onChange={(id) => { setWho(id); setScript(""); }} options={[...identities.map((i) => ({ id: i.id, name: i.name })), { id: "", name: "Just me" }]} /></Section> : null}
      {exercise === "rehearsal" && theirs.length ? <Section title="Words"><Group><Row chevron={false} selected={!scriptId} icon={scriptId ? "circle" : "checkmark.circle.fill"} title="A short text" detail="Put together from your answers" onPress={() => setScript("")} />{theirs.map((s) => <Row key={s.id} chevron={false} selected={s.id === scriptId} icon={s.id === scriptId ? "checkmark.circle.fill" : "circle"} title={s.title} onPress={() => setScript(s.id)} />)}</Group></Section> : null}
      <Section title="Sound"><Group><Row testID="mirror-sound" chevron={false} selected={sound} icon={sound ? "checkmark.circle.fill" : "circle"} title="Record my voice" detail="To hear yourself afterwards. Never video." onPress={() => setSound(!sound)} /></Group></Section>
      <Text size="small" tone="soft">The mirror only shows you yourself. BECOME takes no picture or video, and does not judge how you look or sound.</Text>
      {practices.length ? <Section title="Earlier"><Group>{practices.slice(0, 20).map((p) => <Row key={p.id} testID="practice-row" icon={p.file ? "waveform" : "person.crop.square"} title={p.title} detail={`${day(p.created)} · ${clock(p.seconds)}`} onPress={() => navigation.navigate("Practice", { id: p.id })} />)}</Group></Section> : null}
    </Screen>
  );
}

type Phase = "ready" | "starting" | "running" | "paused" | "saving";
const GLASS = "rgba(18,20,19,0.62)", WHITE = "#FFFFFF", GOLD = "#E2BE7F", RED = "#FF6A5B";
const SIZES = [22, 28, 36, 46];
export function Mirroring({ navigation, route }: Props<"Mirroring">) {
  useKeepAwake();
  const { exercise, about, sound } = route.params, identity = useDoc("identity", route.params.identityId), script = useDoc("script", route.params.scriptId), inset = useSafeAreaInsets(), still = useReducedMotion();
  const list = useMemo(() => steps(exercise, identity, script, about), []), readable = list.every((s) => s.kind === "say"), total = useMemo(() => list.reduce((n, s) => n + words(s.text), 0), [list]);
  const [permission] = useCameraPermissions(), [broken, setBroken] = useState(false), [phase, setPhase] = useState<Phase>("ready"), [seconds, setSeconds] = useState(0), [at, setAt] = useState(0), [ended, end] = useState(false), [settings, showSettings] = useState(false), [zoom, setZoom] = useState(0), [note, setNote] = useState(""), [denied, deny] = useState(false), [stopped, setStopped] = useState(false);
  const size = SIZES[Number(useSetting("mirror.size") ?? 1)] ?? 28, speed = Number(useSetting("mirror.speed") ?? 120), low = useSetting("mirror.low") === "1", keptWay = useSetting("mirror.way"), way = readable && (keptWay ?? (still ? "steps" : "scroll")) === "scroll" ? "scroll" : "steps";
  const set = (name: string, value: string) => void db().set(`mirror.${name}`, value).catch(() => undefined);
  const recorder = useAudioRecorder(RECORDING), state = useAudioRecorderState(recorder, 250), sounding = useRef(false), live = useRef(phase), time = useRef(0), turned = useRef(0), scroller = useRef<ScrollViewInstance>(null), offset = useRef(0), box = useRef({ view: 0, text: 0 }), holding = useRef(false);
  live.current = phase;
  const clear = "transparent", shown = !permission?.granted || broken;

  useEffect(() => { pausePlayer(); return () => { void doneRecording().catch(() => undefined); }; }, []);
  // expo-camera reports nothing when there is no front camera at all, so ask what it found.
  const camera = useRef<CameraView>(null);
  useEffect(() => { if (!permission?.granted) return; const t = setTimeout(() => { camera.current?.getAvailableLensesAsync().then((found) => { if (!found.length) setBroken(true); }, () => setBroken(true)); }, 2500); return () => clearTimeout(t); }, [permission?.granted]);
  const hold = (why = "") => { if (live.current !== "running") return; if (sounding.current) recorder.pause(); live.current = "paused"; setPhase("paused"); setNote(why); };
  useEffect(() => { const s = AppState.addEventListener("change", (next) => { if (next === "background") hold("Paused when you left BECOME."); }); return () => s.remove(); }, [recorder]);
  // A call can stop the recorder; the clock must not run on without it.
  const quiet = useRef(0);
  useEffect(() => {
    if (phase !== "running" || !sounding.current || state.isRecording) { quiet.current = 0; return; }
    quiet.current ||= Date.now();
    if (Date.now() - quiet.current > 900) hold("Recording was interrupted. What you had said is kept.");
  }, [state, phase]);

  const turn = (to: number) => { turned.current = 0; if (to >= list.length) return end(true); setAt(Math.max(0, to)); };
  // One clock moves everything: the time, the page and the scroll. Pausing stops it, and nothing can drift apart.
  useEffect(() => {
    if (phase !== "running") return;
    let frame = 0, before = Date.now(), whole = Math.floor(time.current);
    const beat = () => {
      const now = Date.now(), passed = Math.min(0.5, (now - before) / 1000); before = now;
      time.current += passed;
      if (Math.floor(time.current) !== whole) { whole = Math.floor(time.current); setSeconds(whole); }
      if (!ended && speed) {
        if (way === "steps") { turned.current += passed; if (turned.current >= stepSeconds(list[at]!, speed)) turn(at + 1); }
        else if (!holding.current && box.current.text) {
          const last = Math.max(0, box.current.text - box.current.view);
          offset.current = Math.min(last, offset.current + (passed * box.current.text) / ((total / speed) * 60));
          scroller.current?.scrollTo({ y: offset.current, animated: false });
          if (offset.current >= last) end(true);
        }
      }
      frame = requestAnimationFrame(beat);
    };
    frame = requestAnimationFrame(beat);
    return () => cancelAnimationFrame(frame);
  }, [phase, way, speed, at, ended]);

  const start = async () => {
    setNote(""); setPhase("starting");
    try {
      if (sound && !sounding.current) { if (!(await readyToRecord(recorder, PRACTICE_PREFIX))) { deny(true); setPhase("ready"); return; } sounding.current = true; }
      if (sounding.current) recorder.record();
      deny(false); tick(); setPhase("running");
    } catch (e) { setNote(`BECOME could not start recording. ${said(e)}`); setPhase(time.current ? "paused" : "ready"); }
  };
  const [leaving, leave] = useState<null | (() => void)>(null);
  useEffect(() => { leaving?.(); }, [leaving]);
  const finish = async () => {
    setPhase("saving"); setNote("");
    try {
      let heard: Parameters<typeof keepPractice>[1] = null;
      if (sounding.current) {
        if (!stopped) { await recorder.stop(); setStopped(true); await doneRecording(); }
        if (!recorder.uri) throw new Error("The recording could not be found.");
        const levels = await measure(recorder.uri);
        heard = { uri: recorder.uri, levels, pace: pace(list, levels.spoken, ended) };
      }
      const kept = await keepPractice({ exercise, title: script?.title ?? EXERCISES.find((e) => e.id === exercise)!.name, identityId: identity?.id ?? null, scriptId: script?.id ?? null, seconds: Math.round(time.current) }, heard);
      sounding.current = false; done(); leave(() => () => navigation.replace("Practice", { id: kept.id }));
    } catch (e) { setNote(`This practice is not saved. ${said(e)}`); setPhase("paused"); }
  };
  const close = async () => { if (sounding.current) { sounding.current = false; if (!stopped) await recorder.stop(); } discardPractice(); leave(() => () => navigation.goBack()); };
  usePreventRemove(leaving === null && phase !== "ready", () => { hold(); confirm("Leave the mirror?", sound ? "This practice and its recording will not be kept." : "This practice will not be kept.", "Leave", close); });

  const step = list[at]!, going = phase === "running", begun = phase !== "ready" && phase !== "starting";
  const label = (color: string) => ({ color, fontSize: 15, fontVariant: ["tabular-nums" as const], fontWeight: "600" as const });
  const say = { color: WHITE, fontFamily: SERIF, fontSize: size, lineHeight: size * 1.4 };
  const panel = (
    <View style={{ height: low ? "38%" : "42%", marginHorizontal: 12, borderRadius: 24, overflow: "hidden", backgroundColor: GLASS }}>
      {way === "scroll" ? (
        <ScrollView ref={scroller} testID="mirror-scroll" indicatorStyle="white" scrollEventThrottle={32} onLayout={(e) => { box.current.view = e.nativeEvent.layout.height; }} onContentSizeChange={(_, h) => { box.current.text = h; }}
          onScrollBeginDrag={() => { holding.current = true; }} onScroll={(e) => { if (holding.current) offset.current = Math.max(0, e.nativeEvent.contentOffset.y); }} onScrollEndDrag={(e) => { if (!e.nativeEvent.velocity?.y) holding.current = false; }} onMomentumScrollEnd={() => { holding.current = false; }} contentContainerStyle={{ padding: 22, gap: size * 0.8 }}>
          {list.map((s, i) => <RNText key={i} maxFontSizeMultiplier={1.6} style={say}>{s.text}</RNText>)}
        </ScrollView>
      ) : (
        <ScrollView key={at} indicatorStyle="white" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 22, gap: 10 }}>
          <RNText maxFontSizeMultiplier={1.6} style={label(GOLD)}>{step.kind === "say" ? "Say" : "In your own words"}</RNText>
          <RNText testID="mirror-step" accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.6} style={say}>{step.text}</RNText>
        </ScrollView>
      )}
      {way === "steps" ? <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 10, paddingBottom: 6 }}><IconButton testID="mirror-back" icon="chevron.left" color={WHITE} label="Previous" disabled={!at} onPress={() => { end(false); turn(at - 1); }} /><RNText maxFontSizeMultiplier={1.6} style={label(WHITE)}>{`${at + 1} of ${list.length}`}</RNText><IconButton testID="mirror-next" icon="chevron.right" color={WHITE} label="Next" disabled={ended || at >= list.length - 1 && !begun} onPress={() => turn(at + 1)} /></View> : null}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: "#121413" }}>
      {permission?.granted && !broken ? <CameraView ref={camera} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} facing="front" mode="picture" mute zoom={zoom} active={!leaving} onMountError={() => setBroken(true)} accessibilityLabel="You, in the front camera" /> : null}
      <View style={{ flex: 1, paddingTop: inset.top + 6, paddingBottom: Math.max(inset.bottom, 16), gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12 }}>
          <Round><IconButton testID="mirror-close" icon="xmark" size={18} color={WHITE} label="Close the mirror" onPress={() => navigation.goBack()} /></Round>
          <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: begun ? GLASS : clear }}>{begun ? <>{sound ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: going ? RED : "#A9ABA8" }} /> : null}<RNText testID="mirror-time" maxFontSizeMultiplier={1.6} style={label(WHITE)}>{`${sound ? (going ? "Recording sound  " : "Paused  ") : ""}${clock(seconds)}`}</RNText></> : null}</View>
          <Round><IconButton testID="mirror-settings" icon="textformat.size" size={20} color={WHITE} selected={settings} label="Words and framing" onPress={() => showSettings(!settings)} /></Round>
        </View>
        {low ? null : panel}
        <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 24 }}>{shown && permission ? <RNText testID="no-camera" maxFontSizeMultiplier={1.8} style={{ color: "#C9CBC7", fontSize: 16, lineHeight: 23, textAlign: "center" }}>{broken || permission.granted ? "The camera is not available. The words work without it." : "The mirror is off, because BECOME may not use the camera. The words work without it."}</RNText> : null}{shown && permission && !permission.granted ? <Pressable accessibilityRole="button" onPress={() => Linking.openSettings()} style={{ minHeight: 44, justifyContent: "center" }}><RNText maxFontSizeMultiplier={1.8} style={{ color: GOLD, fontSize: 16, fontWeight: "600", textAlign: "center" }}>Open Settings</RNText></Pressable> : null}</View>
        {low ? panel : null}
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          {denied ? <><Notice tone="danger">BECOME cannot use the microphone. You can allow it in Settings, or go back and practice without sound.</Notice><Button kind="secondary" title="Open Settings" onPress={() => Linking.openSettings()} /></> : null}
          {note ? <Notice tone="voice" icon="pause.circle">{note}</Notice> : null}
          {ended && going ? <Notice icon="checkmark.circle">That was the last of it. Take your time, then finish.</Notice> : null}
          <View style={{ flexDirection: "row", gap: 12 }}>
            {begun ? <View style={{ flex: 1 }}><Button testID="mirror-pause" kind="secondary" icon={going ? "pause.fill" : "play.fill"} title={going ? "Pause" : "Go on"} disabled={phase === "saving" || stopped} onPress={going ? () => hold() : start} /></View> : null}
            <View style={{ flex: 1 }}>{begun ? <Button testID="mirror-finish" kind="voice" icon="checkmark" title="Finish" busy={phase === "saving"} onPress={() => { hold(); return finish(); }} /> : <Button testID="mirror-start" kind="voice" icon={sound ? "mic.fill" : "play.fill"} title={sound ? "Start and record sound" : "Start"} busy={phase === "starting"} onPress={start} />}</View>
          </View>
        </View>
      </View>
      {settings ? <Settings close={() => showSettings(false)}>
        <Text size="note">Size of the words</Text><Chips label="Size of the words" value={size} onChange={(s) => set("size", String(SIZES.indexOf(s)))} options={["Small", "Medium", "Large", "Largest"].map((name, i) => ({ id: SIZES[i]!, name }))} />
        <Text size="note">Speed</Text><Chips label="Speed" value={speed} onChange={(s) => set("speed", String(s))} options={SPEEDS.map((s) => ({ id: s.id as number, name: s.name }))} />
        {readable ? <><Text size="note">Show</Text><Chips label="Show" value={way} onChange={(w) => { offset.current = 0; end(false); setAt(0); turned.current = 0; set("way", w); }} options={[{ id: "scroll", name: "Scrolling" }, { id: "steps", name: "One paragraph at a time" }]} /></> : null}
        <Text size="note">Words at the</Text><Chips label="Words at the" value={low ? "low" : "high"} onChange={(p) => set("low", p === "low" ? "1" : "0")} options={[{ id: "high", name: "Top, near the camera" }, { id: "low", name: "Bottom" }]} />
        {shown ? null : <Range testID="mirror-zoom" label="Closer" value={zoom} max={0.3} onChange={setZoom} show={(v) => (v ? `${Math.round((v / 0.3) * 100)}%` : "Off")} />}
      </Settings> : null}
    </View>
  );
}
const Round = ({ children }: { children: ReactNode }) => <View style={{ borderRadius: 22, backgroundColor: GLASS }}>{children}</View>;
function Settings({ children, close }: { children: ReactNode; close: () => void }) {
  const c = useTheme(), inset = useSafeAreaInsets();
  return <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, justifyContent: "flex-end" }}><Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={close} style={{ flex: 1 }} /><View accessibilityViewIsModal style={{ maxHeight: "72%", backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28 }}><ScrollView contentContainerStyle={{ padding: 20, paddingBottom: Math.max(inset.bottom, 16), gap: 12 }}>{children}<Button testID="mirror-settings-done" title="Done" onPress={close} /></ScrollView></View></View>;
}

/** What is left of a practice: how long, how much of it was speaking, and the sound to hear again. */
export function Practice({ navigation, route }: Props<"Practice">) {
  const practice = useDoc("practice", route.params.id);
  return practice ? <Kept key={practice.id} practice={practice} navigation={navigation} /> : <Screen><Text tone="soft">This practice was deleted.</Text></Screen>;
}
function Kept({ practice, navigation }: { practice: PracticeDoc; navigation: Props<"Practice">["navigation"] }) {
  const c = useTheme(), identity = useDoc("identity", practice.identityId), script = useDoc("script", practice.scriptId), reflections = useList("reflection").filter((r) => r.practiceId === practice.id), file = practice.file ? audioFile(practice.file) : null, there = Boolean(file?.exists), player = useAudioPlayer(there ? { uri: file!.uri } : null, { updateInterval: 200 }), status = useAudioPlayerStatus(player), exercise = EXERCISES.find((e) => e.id === practice.exercise)!;
  useEffect(() => { pausePlayer(); }, []);
  const listen = async () => { if (status.playing) return player.pause(); if (status.didJustFinish || status.currentTime >= status.duration - 0.1) await player.seekTo(0); player.play(); };
  return (
    <Screen>
      <Text testID="practice-title" size="title">{practice.title}</Text>
      <Text size="note" tone="soft">{[practice.title === exercise.name ? null : exercise.name, identity?.name, new Date(practice.created).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })].filter(Boolean).join(" · ")}</Text>
      {file ? there ? <View style={{ gap: 12, marginVertical: 8 }}><Waveform peaks={practice.peaks} height={80} at={status.duration ? status.currentTime / status.duration : 0} /><View style={{ alignItems: "center" }}><IconButton testID="practice-play" icon={status.playing ? "pause.circle.fill" : "play.circle.fill"} size={52} color={c.voice} label={status.playing ? "Pause" : "Listen to yourself"} onPress={listen} /></View></View> : <Notice tone="danger">This recording’s file is missing from your iPhone.</Notice> : null}
      <Group>
        <Row icon="clock" title="In the mirror" detail={clock(practice.seconds)} />
        {practice.spoken === null ? null : <Row testID="practice-spoken" icon="waveform" title="Speaking" detail={practice.spoken < 1 ? "No voice was heard" : clock(practice.spoken)} />}
        {practice.pace === null ? null : <Row icon="metronome" title={`About ${practice.pace} words a minute`} detail="If you read the words as written. Around 110 to 130 is an unhurried reading pace." />}
      </Group>
      <Group>
        {reflections.map((r) => <Row key={r.id} icon="text.quote" title="Your reflection" detail={Object.values(r.answers).find((a) => a?.trim())} onPress={() => navigation.navigate("Reflect", { id: r.id })} />)}
        {reflections.length ? null : <Row testID="practice-reflect" icon="text.quote" title="Reflect on this" detail="Only if you want to" onPress={() => navigation.navigate("Reflect", { identityId: practice.identityId, practiceId: practice.id })} />}
        <Row testID="practice-again" icon="arrow.clockwise" title="Practice again" onPress={() => navigation.popTo("Mirror", { identityId: practice.identityId, ...(script ? { scriptId: script.id } : {}) })} />
        <Row testID="practice-delete" icon="trash" tone="danger" title="Delete this practice" chevron={false} onPress={() => confirm("Delete this practice?", practice.file ? "Its recording is deleted too. This cannot be undone." : "This cannot be undone.", "Delete", async () => { player.replace(null); await remove("practice", practice.id); navigation.goBack(); })} />
      </Group>
    </Screen>
  );
}
