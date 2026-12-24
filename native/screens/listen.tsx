import { useEffect, useRef, useState } from "react";
import { Alert, Animated, Easing, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AMBIENCES, clock, type Session } from "../../shared/model";
import { DAY_NAMES, daysLabel } from "../../shared/routines";
import { audioFile, db, remove, useDoc, useList } from "../lib/db";
import { RATES, seek, setRate, setSleep, setVolume, stop, toggle, usePlaying } from "../lib/player";
import { clearReminders, schedule } from "../lib/reminders";
import type { Props } from "../nav";
import { Button, Chips, confirm, Empty, Field, Group, IconButton, Notice, Range, Row, said, Screen, Section, Text, tick, useReducedMotion, Voiceprint } from "../ui/kit";
import { useTheme } from "../ui/theme";
import { listenTo, SessionRow } from "./tabs";

/** Share a finished recording under its own title, not its storage name. */
async function share(session: Session) {
  const copy = new File(Paths.cache, `${session.title.replace(/[/\\:*?"<>|]+/g, " ").trim().slice(0, 60) || "Recording"}${session.generated ? " (AI voice)" : ""}.wav`);
  try { if (copy.exists) copy.delete(); await audioFile(session.file).copy(copy); await Sharing.shareAsync(copy.uri, { mimeType: "audio/wav", UTI: "com.microsoft.waveform-audio", dialogTitle: session.title }); }
  catch (e) { Alert.alert("This recording could not be shared", said(e)); } finally { if (copy.exists) copy.delete(); }
}
const SLEEP = [{ id: "off", name: "Off" }, { id: "end", name: "End of recording" }, { id: "5", name: "5 min" }, { id: "15", name: "15 min" }, { id: "30", name: "30 min" }];

export function Player({ navigation }: Props<"Player">) {
  const c = useTheme(), inset = useSafeAreaInsets(), p = usePlaying(), still = useReducedMotion(), session = useDoc("session", p.session?.id), [drag, setDrag] = useState<number | null>(null), [more, setMore] = useState(false), breath = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (still || !p.playing) { breath.stopAnimation(); Animated.timing(breath, { toValue: 0, duration: 600, useNativeDriver: true }).start(); return; } const loop = Animated.loop(Animated.sequence([Animated.timing(breath, { toValue: 1, duration: 4500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }), Animated.timing(breath, { toValue: 0, duration: 5500, easing: Easing.inOut(Easing.sin), useNativeDriver: true })])); loop.start(); return () => loop.stop(); }, [p.playing, still]);
  if (!session || !p.session) return <Screen><View style={{ height: inset.top }} /><Empty title="Nothing is playing" line="Choose a recording from Listen." action="Close" onAction={() => navigation.goBack()} /></Screen>;
  const at = drag ?? p.at, who = db().get("identity", session.identityId)?.name, sleep = p.sleep === null ? "off" : p.sleep === "end" ? "end" : null;
  return (
    <Screen style={{ paddingTop: inset.top + 4, gap: 18 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}><IconButton testID="close-player" icon="chevron.down" label="Close player" onPress={() => navigation.goBack()} /><IconButton icon={session.favorite ? "heart.fill" : "heart"} color={session.favorite ? c.voice : c.ink} label={session.favorite ? "Remove from favorites" : "Add to favorites"} selected={session.favorite} onPress={() => { tick(); return db().patch("session", session.id, { favorite: !session.favorite }); }} /></View>
      <Animated.View style={{ alignItems: "center", paddingVertical: 18, transform: [{ scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] }}><Voiceprint peaks={session.peaks} size={280} at={p.seconds ? at / p.seconds : 0} /></Animated.View>
      <View style={{ gap: 4 }}><Text testID="player-title" size="title" style={{ textAlign: "center" }}>{session.title}</Text><Text tone="soft" style={{ textAlign: "center" }}>{[who ?? (session.generated ? null : "In your own voice"), session.generated ? "AI voice" : null].filter(Boolean).join(" · ")}</Text></View>
      {p.error ? <Notice tone="danger">{p.error}</Notice> : null}
      <Range testID="scrub" label={clock(at)} value={at} max={Math.max(p.seconds, 1)} onChange={setDrag} onDone={(v) => { seek(v); setDrag(null); }} show={(v) => `-${clock(p.seconds - v)}`} tint={c.voice} />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 34 }}>
        <IconButton icon="gobackward.15" size={32} label="Back 15 seconds" onPress={() => seek(p.at - 15)} />
        <IconButton testID="play-pause" icon={p.playing ? "pause.circle.fill" : "play.circle.fill"} size={76} label={p.playing ? "Pause" : "Play"} onPress={toggle} />
        <IconButton icon="goforward.15" size={32} label="Forward 15 seconds" onPress={() => seek(p.at + 15)} />
      </View>
      {p.finished ? <Button kind="secondary" icon="text.quote" title="Reflect on this" onPress={() => navigation.replace("Reflect", { sessionId: session.id, identityId: session.identityId })} /> : null}
      <Button testID="player-options" kind="quiet" title={more ? "Fewer options" : typeof p.sleep === "number" ? `Options · stops in ${clock((p.sleep - Date.now()) / 1000)}` : "Speed, sleep timer and more"} onPress={() => setMore(!more)} />
      {more ? <>
        <Text size="note">Speed</Text><Chips label="Speed" value={p.rate} onChange={setRate} options={RATES.map((r) => ({ id: r, name: `${r}×` }))} />
        <Text size="note">Stop after</Text><Chips label="Sleep timer" value={(sleep ?? "") as string} onChange={(s) => setSleep(s === "off" ? null : s === "end" ? "end" : Number(s))} options={SLEEP} />
        <Range label="Volume in BECOME" value={p.volume} onChange={setVolume} show={(v) => `${Math.round(v * 100)}%`} />
        <Group><Row icon="square.and.arrow.up" title="Share audio" onPress={() => share(session)} /><Row icon="ellipsis" title="Mix, playlists and delete" onPress={() => { navigation.goBack(); navigation.navigate("Recording", { id: session.id }); }} /></Group>
      </> : null}
    </Screen>
  );
}

export function Recording({ navigation, route }: Props<"Recording">) {
  const session = useDoc("session", route.params.id), playlists = useList("playlist"), script = useDoc("script", session?.scriptId), [name, setName] = useState(session?.title ?? "");
  if (!session) return <Screen><Text tone="soft">This recording was deleted.</Text></Screen>;
  const m = session.mix, rename = () => { const t = name.trim(); if (t && t !== session.title) void db().patch("session", session.id, { title: t }); };
  return (
    <Screen>
      <View style={{ alignItems: "center", gap: 8 }}><Voiceprint peaks={session.peaks} size={150} /></View>
      <Field label="Title" value={name} onChangeText={setName} onBlur={rename} onSubmitEditing={rename} maxLength={80} returnKeyType="done" />
      <Text size="note" tone="soft">{[clock(session.seconds), AMBIENCES.find((a) => a.id === m.ambience)!.name, m.rounds > 1 ? `${m.rounds} times through` : null, new Date(session.created).toLocaleDateString(), session.generated ? "AI voice" : null].filter(Boolean).join(" · ")}</Text>
      <Button kind="voice" icon="play.fill" title="Listen" onPress={() => listenTo(navigation as never, session)} />
      <Group>
        <Row icon={session.favorite ? "heart.fill" : "heart"} title={session.favorite ? "Remove from favorites" : "Add to favorites"} chevron={false} onPress={() => db().patch("session", session.id, { favorite: !session.favorite })} />
        <Row icon="slider.horizontal.3" title="Change the mix" onPress={() => navigation.navigate("Mix", { scriptId: session.scriptId, sessionId: session.id })} />
        {script ? <Row icon="doc.text" title="Open its script" onPress={() => navigation.navigate("Script", { id: script.id })} /> : null}
        <Row icon="bell" title="Set a time to listen" onPress={() => navigation.navigate("Routine", { sessionId: session.id })} />
        <Row testID="share-audio" icon="square.and.arrow.up" title="Share audio" detail="An ordinary WAV file, yours to keep" chevron={false} onPress={() => share(session)} />
      </Group>
      {playlists.length ? <Section title="Playlists"><Group>{playlists.map((p) => { const on = p.sessionIds.includes(session.id); return <Row key={p.id} title={p.name} chevron={false} selected={on} icon={on ? "checkmark.circle.fill" : "circle"} onPress={() => db().patch("playlist", p.id, { sessionIds: on ? p.sessionIds.filter((s) => s !== session.id) : [...p.sessionIds, session.id] })} />; })}</Group></Section> : null}
      <Group><Row testID="delete-recording" icon="trash" tone="danger" title="Delete recording" chevron={false} onPress={() => confirm(`Delete “${session.title}”?`, "The finished recording is deleted. Your script and voice recordings are kept.", "Delete", async () => { await stop((s) => s.id === session.id); await remove("session", session.id); navigation.goBack(); })} /></Group>
    </Screen>
  );
}

export function Playlist({ navigation, route }: Props<"Playlist">) {
  const list = useDoc("playlist", route.params.id), sessions = useList("session"), [name, setName] = useState(list?.name ?? "");
  if (!list) return <Screen><Text tone="soft">This playlist was deleted.</Text></Screen>;
  const inside = list.sessionIds.map((id) => sessions.find((s) => s.id === id)).filter((s): s is Session => Boolean(s)), others = sessions.filter((s) => !list.sessionIds.includes(s.id)), set = (sessionIds: string[]) => db().patch("playlist", list.id, { sessionIds });
  const rename = () => { const t = name.trim(); if (t && t !== list.name) void db().patch("playlist", list.id, { name: t }); };
  const up = (i: number) => { const ids = [...list.sessionIds]; [ids[i - 1], ids[i]] = [ids[i]!, ids[i - 1]!]; return set(ids); };
  return (
    <Screen>
      <Field label="Name" value={name} onChangeText={setName} onBlur={rename} onSubmitEditing={rename} maxLength={60} returnKeyType="done" />
      {inside.length ? <><Button kind="voice" icon="play.fill" title={`Play all, ${clock(inside.reduce((n, s) => n + s.seconds, 0))}`} onPress={() => listenTo(navigation as never, inside[0]!, inside.slice(1))} /><Group>{inside.map((s, i) => <Row key={s.id} title={s.title} detail={clock(s.seconds)} left={<Voiceprint peaks={s.peaks} size={42} />} onPress={() => listenTo(navigation as never, s, inside.slice(i + 1))} right={<View style={{ flexDirection: "row" }}>{i ? <IconButton icon="arrow.up" size={18} label={`Move ${s.title} up`} onPress={() => up(i)} /> : null}<IconButton icon="minus.circle" size={20} label={`Remove ${s.title}`} onPress={() => set(list.sessionIds.filter((x) => x !== s.id))} /></View>} />)}</Group></> : <Text tone="soft">Add recordings to play one after another.</Text>}
      {others.length ? <Section title="Add"><Group>{others.map((s) => <Row key={s.id} icon="plus.circle" title={s.title} detail={clock(s.seconds)} chevron={false} onPress={() => set([...list.sessionIds, s.id])} />)}</Group></Section> : null}
      <Group><Row icon="trash" tone="danger" title="Delete playlist" chevron={false} onPress={() => confirm(`Delete “${list.name}”?`, "The recordings in it are kept.", "Delete", async () => { await remove("playlist", list.id); navigation.goBack(); })} /></Group>
    </Screen>
  );
}

export function History() {
  const plays = useList("play"), sessions = useList("session");
  if (!plays.length) return <Screen><Empty title="Nothing yet" line="What you listen to will be listed here, on this iPhone only." /></Screen>;
  return <Screen><Group>{plays.slice(0, 200).map((p) => { const s = sessions.find((x) => x.id === p.sessionId); return s ? <SessionRow key={p.id} session={s} detail={`${new Date(p.created).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · ${p.completed ? "to the end" : clock(p.seconds)}`} /> : null; })}</Group><Button kind="danger" title="Clear history" onPress={() => confirm("Clear your listening history?", "Recordings are not affected.", "Clear", async () => { for (const p of plays) await db().remove("play", p.id); })} /></Screen>;
}

export function Routines({ navigation }: Props<"Routines">) {
  const routines = useList("routine"), sessions = useList("session"), [note, setNote] = useState("");
  return (
    <Screen footer={<Button testID="new-routine" icon="plus" title="New routine" onPress={() => navigation.navigate("Routine", {})} />}>
      {note ? <Notice tone="danger">{note}</Notice> : null}
      {routines.length ? routines.map((r) => <View key={r.id} style={{ gap: 8 }}><Group><Row icon={r.enabled ? "bell.fill" : "bell.slash"} title={r.name} detail={`${new Date(2026, 0, 1, r.hour, r.minute).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} · ${daysLabel(r.days)}${r.enabled ? "" : " · Off"}`} onPress={() => navigation.navigate("Routine", { id: r.id })} />{r.sessionId ? sessions.filter((s) => s.id === r.sessionId).map((s) => <SessionRow key={s.id} session={s} />) : null}</Group></View>) : <Empty title="A time that is yours" line="In the morning, before something important, or as the day ends. BECOME reminds you, and never counts what you missed." />}
    </Screen>
  );
}
const IDEAS = [{ name: "Morning", days: [1, 2, 3, 4, 5, 6, 7], hour: 7, minute: 30 }, { name: "Before a meeting", days: [2, 3, 4, 5, 6], hour: 8, minute: 45 }, { name: "Evening", days: [1, 2, 3, 4, 5, 6, 7], hour: 21, minute: 30 }];
export function Routine({ navigation, route }: Props<"Routine">) {
  const kept = useDoc("routine", route.params.id), sessions = useList("session"), c = useTheme();
  const [r, setR] = useState(() => ({ ...IDEAS[0]!, sessionId: route.params.sessionId ?? null, enabled: true, ...(kept ? { name: kept.name, days: kept.days, hour: kept.hour, minute: kept.minute, sessionId: kept.sessionId, enabled: kept.enabled } : {}) })), [busy, work] = useState(false), change = (x: Partial<typeof r>) => setR((o) => ({ ...o, ...x }));
  const save = async () => {
    work(true);
    try {
      const fields = { ...r, name: r.name.trim() || "Listen" }, doc = kept ? await db().patch("routine", kept.id, fields) : await db().add("routine", { ...fields, notificationIds: [] });
      if (!(await schedule(doc.id))) Alert.alert("Saved without a reminder", "Notifications are off for BECOME. You can allow them in the Settings app, then save this routine again.");
      navigation.goBack();
    } catch (e) { Alert.alert("This routine could not be saved", said(e)); } finally { work(false); }
  };
  return (
    <Screen footer={<Button testID="save-routine" title="Save" busy={busy} disabled={!r.days.length} onPress={save} />}>
      {kept ? null : <Chips label="Ideas" value={r.name} options={IDEAS.map((i) => ({ id: i.name, name: i.name }))} onChange={(n) => change(IDEAS.find((i) => i.name === n)!)} />}
      <Field label="Name" value={r.name} onChangeText={(name) => change({ name })} maxLength={40} returnKeyType="done" />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><Text>Time</Text><DateTimePicker mode="time" display="compact" accentColor={c.moss} value={new Date(2026, 0, 1, r.hour, r.minute)} onValueChange={(_, d) => change({ hour: d.getHours(), minute: d.getMinutes() })} /></View>
      <Text size="note">Days</Text><Chips label="Days" value={r.days} options={DAY_NAMES.map((name, i) => ({ id: i + 1, name }))} onChange={(d) => change({ days: r.days.includes(d) ? r.days.filter((x) => x !== d) : [...r.days, d].sort() })} />
      {sessions.length ? <Section title="Listen to"><Group>{[<Row key="none" chevron={false} title="Decide then" icon={r.sessionId ? "circle" : "checkmark.circle.fill"} selected={!r.sessionId} onPress={() => change({ sessionId: null })} />, ...sessions.map((s) => <Row key={s.id} chevron={false} title={s.title} detail={clock(s.seconds)} icon={r.sessionId === s.id ? "checkmark.circle.fill" : "circle"} selected={r.sessionId === s.id} onPress={() => change({ sessionId: s.id })} />)]}</Group></Section> : null}
      <Group><Row chevron={false} selected={r.enabled} icon={r.enabled ? "bell.fill" : "bell.slash"} title={r.enabled ? "Reminder on" : "Reminder off"} detail={r.enabled ? "iOS will ask for permission the first time" : undefined} onPress={() => change({ enabled: !r.enabled })} /></Group>
      {kept ? <Group><Row icon="trash" tone="danger" title="Delete routine" chevron={false} onPress={() => confirm(`Delete “${kept.name}”?`, "Its reminders stop.", "Delete", async () => { await clearReminders(kept); await remove("routine", kept.id); navigation.goBack(); })} /></Group> : null}
    </Screen>
  );
}
