/** Your AI voice: agree, read a sample, hear it, use it on a script, and delete it. All of it happens on this iPhone. */
import { useEffect, useRef, useState } from "react";
import { AppState, Linking, View } from "react-native";
import { usePreventRemove } from "@react-navigation/native";
import { useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from "expo-audio";
import { useKeepAwake } from "expo-keep-awake";
import { clock, paragraphs, type Take, type Voice as VoiceDoc } from "../../shared/model";
import { voiceAllowance } from "../../shared/plans";
import { DELIVERIES, Stopped, type Delivery } from "../../shared/speech";
import { AGREEMENT, PREVIEW, SAMPLE, sampleProblem } from "../../shared/voice";
import { audioFile, db, discardPractice, PRACTICE_PREFIX, remove, useDoc, useList, useSetting } from "../lib/db";
import { tier, usePlans } from "../lib/plans";
import { pause, stop } from "../lib/player";
import { doneRecording, measure, readyToRecord, RECORDING } from "../lib/studio";
import { forgetSample, learnVoice, sayPreview, speakParagraph, VOICE_SECONDS } from "../lib/voice";
import type { Props } from "../nav";
import { Button, Card, Chips, confirm, done, Group, IconButton, Notice, Row, said, Screen, Section, Text, tick, Waveform } from "../ui/kit";
import { useTheme } from "../ui/theme";

export function useVoiceAllowance() { const plan = tier(usePlans()), used = Number(useSetting(VOICE_SECONDS) ?? 0); return { ...voiceAllowance(plan, used), plan }; }
const left = (a: ReturnType<typeof useVoiceAllowance>) => (a.left === Infinity ? null : a.allowed ? `Your free try: about ${Math.ceil(a.left)} seconds left.` : "Your free try is used up. What you made stays yours.");

export function Voice({ navigation }: Props<"Voice">) {
  const voice = useList("voice")[0], [anew, setAnew] = useState(false);
  return voice && !anew ? <Mine voice={voice} navigation={navigation} again={() => setAnew(true)} /> : <Learn replacing={Boolean(voice)} finished={() => setAnew(false)} />;
}

type Phase = "ready" | "starting" | "recording" | "checking" | "review" | "learning";
function Learn({ replacing, finished }: { replacing: boolean; finished(): void }) {
  useKeepAwake();
  const c = useTheme(), [agreed, agree] = useState(false), [keep, setKeep] = useState(false), [phase, setPhase] = useState<Phase>("ready"), [problem, fail] = useState(""), [denied, deny] = useState(false), [sample, setSample] = useState<{ uri: string; levels: Awaited<ReturnType<typeof measure>> } | null>(null);
  const recorder = useAudioRecorder(RECORDING), state = useAudioRecorderState(recorder, 200), player = useAudioPlayer(null, { updateInterval: 200 }), status = useAudioPlayerStatus(player), live = useRef(phase);
  live.current = phase;
  useEffect(() => { pause(); return () => { if (live.current !== "learning") discardPractice(); void doneRecording().catch(() => undefined); }; }, []);
  const abandon = async (why: string) => { setPhase("ready"); fail(why); try { await recorder.stop(); } catch { /* it had stopped */ } discardPractice(); await doneRecording().catch(() => undefined); };
  useEffect(() => { const s = AppState.addEventListener("change", (next) => { if (next === "background" && live.current === "recording") void abandon("Recording stopped when you left BECOME. Please read it again."); }); return () => s.remove(); }, []);
  const silent = useRef(0);
  useEffect(() => {
    if (phase !== "recording" || state.isRecording) { silent.current = 0; return; }
    silent.current ||= Date.now();
    if (Date.now() - silent.current > 1200) void abandon("Recording was interrupted. Please read it again.");
  }, [state, phase]);
  const start = async () => {
    fail(""); setPhase("starting");
    try { if (!(await readyToRecord(recorder, PRACTICE_PREFIX))) { deny(true); setPhase("ready"); return; } deny(false); recorder.record(); tick(); setPhase("recording"); } catch (e) { fail(said(e)); setPhase("ready"); }
  };
  const finish = async () => {
    setPhase("checking");
    try {
      await recorder.stop(); await doneRecording();
      if (!recorder.uri) throw new Error("The recording could not be found.");
      const levels = await measure(recorder.uri), wrong = sampleProblem(levels);
      if (wrong) { discardPractice(); fail(wrong); setPhase("ready"); return; }
      setSample({ uri: recorder.uri, levels }); player.replace({ uri: recorder.uri }); setPhase("review");
    } catch (e) { fail(said(e)); setPhase("ready"); }
  };
  const again = () => { player.pause(); player.replace(null); setSample(null); discardPractice(); fail(""); setPhase("ready"); };
  const learn = async () => {
    player.pause(); player.replace(null); fail(""); setPhase("learning");
    try { await learnVoice(sample!.uri, { agreed: Date.now(), statement: AGREEMENT }, keep); done(); finished(); } catch (e) { fail(`Your voice could not be learned. ${said(e)}`); setSample(null); discardPractice(); setPhase("ready"); }
  };
  usePreventRemove(phase === "learning", () => undefined);
  const busy = phase === "recording" || phase === "checking";
  return (
    <Screen footer={<View style={{ gap: 14 }}>
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      {denied ? <><Notice tone="danger">BECOME cannot use the microphone. You can allow it in Settings.</Notice><Button kind="secondary" title="Open Settings" onPress={() => Linking.openSettings()} /></> : null}
      {phase === "review" || phase === "learning" ? <><Button testID="learn-voice" title={phase === "learning" ? "Learning your voice" : "Learn my voice"} busy={phase === "learning"} onPress={learn} />{phase === "review" ? <Button kind="quiet" title="Read it again" onPress={again} /> : null}</>
        : busy ? <Button testID="sample-done" icon="checkmark" title={phase === "checking" ? "Checking" : `Done, ${clock(state.durationMillis / 1000)}`} busy={phase === "checking"} onPress={finish} />
        : <Button testID="sample-start" kind="voice" icon="mic.fill" title="Read it aloud" disabled={!agreed} busy={phase === "starting"} onPress={start} />}
    </View>}>
      <Text size="title">{replacing ? "Make your voice again" : "Your AI voice"}</Text>
      {phase === "review" || phase === "learning" ? <>
        <Text tone="soft">That will do well. Listen if you like, then let BECOME learn it.</Text>
        <Waveform peaks={sample?.levels.peaks ?? []} />
        <View style={{ alignItems: "center" }}><IconButton icon={status.playing ? "pause.circle.fill" : "play.circle.fill"} size={48} color={c.voice} label={status.playing ? "Pause" : "Listen to it"} disabled={phase === "learning"} onPress={async () => { if (status.playing) return player.pause(); if (status.currentTime >= status.duration - 0.1) await player.seekTo(0); player.play(); }} /></View>
        <Group><Row testID="keep-sample" chevron={false} selected={keep} icon={keep ? "checkmark.circle.fill" : "circle"} title="Keep this recording" detail="Not needed. If you leave this off, it is deleted once your voice is learned." onPress={() => { if (phase === "review") setKeep(!keep); }} /></Group>
      </> : <>
        {busy ? null : <>
          <Text tone="soft">Read a few sentences aloud, and BECOME can say your scripts in a voice like yours. It is made by a computer: close to you, but not you, and it is always marked as an AI voice.</Text>
          <Card style={{ gap: 8 }}><Text size="note">It is learned and spoken on this iPhone. Nothing is sent to us or to anyone else, and nothing is used to train anything.</Text><Text size="note">You can delete it at any time, with everything it said if you like.</Text></Card>
          <Group><Row testID="voice-agree" chevron={false} selected={agreed} icon={agreed ? "checkmark.circle.fill" : "circle"} title="I agree" detail={AGREEMENT} onPress={() => agree(!agreed)} /></Group>
          <Text size="small" tone="soft">Only your own voice, read here by you. There is no way to bring in a recording from somewhere else.</Text>
        </>}
        <Section title="Read this aloud"><Text testID="sample-text" size="read">{SAMPLE}</Text></Section>
      </>}
    </Screen>
  );
}

function Mine({ voice, navigation, again }: { voice: VoiceDoc; navigation: Props<"Voice">["navigation"]; again(): void }) {
  const c = useTheme(), a = useVoiceAllowance(), made = useList("take").filter((t) => t.madeWith === voice.id), [saying, setSaying] = useState(false), [problem, fail] = useState(""), sampleFile = voice.file ? audioFile(voice.file) : null, player = useAudioPlayer(null, { updateInterval: 200 }), status = useAudioPlayerStatus(player), off = useRef(false);
  useEffect(() => { pause(); return () => { off.current = true; discardPractice(); }; }, []);
  const hear = async () => { fail(""); setSaying(true); try { const uri = await sayPreview(voice, PREVIEW, () => off.current); if (!off.current) { player.replace({ uri }); player.play(); } } catch (e) { if (!(e instanceof Stopped)) fail(said(e)); } finally { setSaying(false); } };
  const erase = async (all: boolean) => { player.replace(null); if (all) await stop((s) => Boolean(s.generated)); await remove("voice", voice.id, { withContents: all }); done(); };
  return (
    <Screen>
      <Text testID="voice-ready" size="title">Your AI voice</Text>
      <Text tone="soft">{`Learned on this iPhone on ${new Date(voice.created).toLocaleDateString(undefined, { dateStyle: "long" })}. Open a script and choose “Say it in my AI voice”.`}</Text>
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      {left(a) ? <Notice>{left(a)!}</Notice> : null}
      <Button testID="hear-voice" kind="voice" icon="play.fill" title={saying ? "Saying a few words" : "Hear it"} busy={saying} disabled={!a.allowed} onPress={hear} />
      {a.plan === "pro" ? null : <Button testID="voice-plans" kind="secondary" title="See BECOME Pro" onPress={() => navigation.navigate("Plans", { feature: "voice" })} />}
      <Section title="Yours to control"><Group>
        <Row testID="voice-again" icon="arrow.clockwise" title="Make it again" detail="If it does not sound like you" onPress={again} />
        {voice.file && sampleFile ? <Row icon={status.playing ? "pause" : "waveform"} title="Listen to the recording it came from" chevron={false} onPress={() => { if (status.playing) return player.pause(); player.replace({ uri: sampleFile.uri }); player.play(); }} /> : null}
        {voice.file ? <Row testID="forget-sample" icon="trash" title="Delete that recording" detail="Your voice keeps working without it" chevron={false} onPress={() => confirm("Delete the recording?", "The sample you read aloud is deleted. Your AI voice stays.", "Delete", async () => { player.replace(null); await forgetSample(voice); })} /> : null}
        <Row testID="delete-voice" icon="trash" tone="danger" title="Delete my AI voice" detail="It can no longer say anything" chevron={false} onPress={() => confirm("Delete your AI voice?", "What BECOME learned, and the recording it came from, are deleted from this iPhone. What it already said is kept.", "Delete voice", () => erase(false))} />
        {made.length ? <Row testID="delete-voice-all" icon="trash" tone="danger" title="Delete it and everything it said" detail={`${made.length} passage${made.length === 1 ? "" : "s"}, and the recordings made from them`} chevron={false} onPress={() => confirm("Delete your AI voice and everything it said?", "The voice, every passage it said and every finished recording made with them are deleted. This cannot be undone.", "Delete all of it", () => erase(true))} /> : null}
      </Group></Section>
      <Section title="What you agreed to"><Text tone="soft">{`${voice.statement}\n${new Date(voice.agreed).toLocaleString(undefined, { dateStyle: "long", timeStyle: "short" })}`}</Text><Text size="small" tone="soft">Deleting the voice takes this back.</Text></Section>
      <Text size="small" tone="soft">Made with Pocket TTS by Kyutai, CC BY 4.0. It is a computer’s version of your voice. Do not use it to make anyone believe you said something you did not.</Text>
    </Screen>
  );
}

/** One script, a paragraph at a time. Any of them can be said again without touching the others. */
export function Speak({ navigation, route }: Props<"Speak">) {
  useKeepAwake();
  const c = useTheme(), script = useDoc("script", route.params.scriptId), voice = useList("voice")[0], all = useList("take"), parts = paragraphs(script?.body ?? ""), a = useVoiceAllowance(), keptDelivery = useSetting("voice.delivery"), delivery: Delivery = keptDelivery && keptDelivery in DELIVERIES ? (keptDelivery as Delivery) : "natural";
  const [now, setNow] = useState<{ index: number; at: number } | null>(null), [problem, fail] = useState(""), [playing, setPlaying] = useState<string | null>(null), off = useRef(false), player = useAudioPlayer(null, { updateInterval: 200 }), status = useAudioPlayerStatus(player);
  const said_ = (i: number): Take | undefined => all.find((t) => t.scriptId === script?.id && t.paragraph === i && t.madeWith !== undefined && t.words === parts[i]), missing = parts.map((_, i) => i).filter((i) => !said_(i));
  useEffect(() => { pause(); return () => { off.current = true; }; }, []);
  useEffect(() => { if (status.didJustFinish) setPlaying(null); }, [status.didJustFinish]);
  const speak = async (which: number[]) => {
    if (!voice || !script) return;
    player.pause(); setPlaying(null); fail(""); off.current = false;
    try {
      for (const index of which) {
        setNow({ index, at: 0 });
        const old = said_(index), take = await speakParagraph(voice, script, index, delivery, (at) => setNow({ index, at }), () => off.current);
        // The one before it goes, unless a finished recording was made from it.
        if (old && old.id !== take.id && !db().list("session").some((s) => s.takeIds.includes(old.id))) await remove("take", old.id);
      }
      done();
    } catch (e) { if (!(e instanceof Stopped)) fail(said(e)); } finally { setNow(null); }
  };
  usePreventRemove(now !== null, ({ data }) => confirm("Stop here?", "What was already said is kept.", "Stop", () => { off.current = true; setNow(null); setTimeout(() => navigation.dispatch(data.action), 50); }));
  if (!script) return <Screen><Text tone="soft">This script was deleted.</Text></Screen>;
  if (!voice) return <Screen><Text size="title">Your AI voice</Text><Text tone="soft">BECOME can learn your voice on this iPhone, and say your scripts for you.</Text><Button testID="set-up-voice" title="Set it up" onPress={() => navigation.navigate("Voice")} /></Screen>;
  return (
    <Screen footer={<>
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      {now ? <Button testID="stop-saying" kind="secondary" title={`Stop, ${Math.round(now.at * 100)}% of paragraph ${now.index + 1}`} onPress={() => { off.current = true; }} />
        : missing.length ? a.allowed ? <Button testID="say-all" kind="voice" icon="waveform" title={missing.length === parts.length ? "Say it" : `Say the other ${missing.length}`} onPress={() => speak(missing)} /> : <Button testID="voice-plans" title="See BECOME Pro" onPress={() => navigation.navigate("Plans", { feature: "voice" })} />
        : <Button testID="speak-make" title="Make your recording" onPress={() => navigation.replace("Mix", { scriptId: script.id, takeIds: parts.map((_, i) => said_(i)!.id) })} />}
      {left(a) ? <Text testID="voice-left" size="small" tone="soft" style={{ textAlign: "center" }}>{left(a)!}</Text> : null}
    </>}>
      <Text size="title">{script.title}</Text>
      <Text size="small" tone="soft">An AI voice, made from yours, on this iPhone.</Text>
      <Section title="How it is said"><Chips label="How it is said" value={delivery} onChange={(id) => { if (!now) void db().set("voice.delivery", id); }} options={(Object.keys(DELIVERIES) as Delivery[]).map((id) => ({ id, name: DELIVERIES[id].name }))} /></Section>
      {parts.map((text, i) => { const take = said_(i), on = playing === take?.id && status.playing; return (
        <Card key={i} style={{ gap: 10 }}>
          <Text size="read">{text}</Text>
          {now?.index === i ? <Text testID="saying" size="note" tone="voice">{`Saying it, ${Math.round(now.at * 100)}%`}</Text> : take ? <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <IconButton testID={`hear-${i}`} icon={on ? "pause.circle.fill" : "play.circle.fill"} size={34} color={c.voice} label={on ? "Pause" : `Listen to paragraph ${i + 1}`} onPress={() => { if (on) return player.pause(); player.replace({ uri: audioFile(take.file).uri }); player.play(); setPlaying(take.id); }} />
            <Text size="note" tone="soft" style={{ flex: 1 }}>{`${clock(take.seconds)} · AI voice`}</Text>
            <IconButton testID={`again-${i}`} icon="arrow.clockwise" label={`Say paragraph ${i + 1} again`} disabled={Boolean(now) || !a.allowed} onPress={() => speak([i])} />
          </View> : null}
        </Card>
      ); })}
    </Screen>
  );
}
