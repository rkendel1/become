import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { AMBIENCES, clock, about, MODES, type Session } from "../../shared/model";
import { readingSeconds } from "../../shared/compose";
import { daysLabel, daysListened, nextTime } from "../../shared/routines";
import { db, discardUnfinished, unfinished, useList, useSetting } from "../lib/db";
import { play } from "../lib/player";
import { keepTake, measure } from "../lib/studio";
import type { Nav } from "../nav";
import { Button, Card, Chips, confirm, Empty, Field, Group, IconButton, InTab, Notice, Row, said, Screen, Section, Text, Voiceprint, type RowProps } from "../ui/kit";

const go = () => useNavigation<Nav>();
const Header = ({ title, over, action }: { title: string; over?: string; action?: ReactNode }) => <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8, marginBottom: 6 }}><View style={{ flex: 1 }}>{over ? <Text size="note" tone="soft">{over}</Text> : null}<Text size="display">{title}</Text></View>{action}</View>;
export const listenTo = (n: Nav, session: Session, queue: Session[] = []) => { void play(session, queue.map((s) => s.id)); n.navigate("Player"); };
export function SessionRow({ session, queue = [], detail }: { session: Session; queue?: Session[]; detail?: string }) {
  const n = go(), who = db().get("identity", session.identityId)?.name;
  const p: RowProps = { title: session.title, detail: [detail ?? [clock(session.seconds), who].filter(Boolean).join(" · "), session.generated ? "AI voice" : null].filter(Boolean).join(" · "), left: <Voiceprint peaks={session.peaks} size={46} />, onPress: () => listenTo(n, session, queue), right: <IconButton icon="ellipsis" label={`Options for ${session.title}`} onPress={() => n.navigate("Recording", { id: session.id })} /> };
  return <Row {...p} />;
}
const day = (at: number) => new Date(at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export function Home() {
  const n = go(), identities = useList("identity"), scripts = useList("script"), takes = useList("take"), sessions = useList("session"), routines = useList("routine"), plays = useList("play"), focusId = useSetting("focus");
  const focus = identities.find((i) => i.id === focusId) ?? identities[0];
  const hour = new Date().getHours(), greeting = hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const theirs = <T extends { identityId: string | null }>(list: T[]) => list.find((x) => x.identityId === focus?.id);
  const session = sessions.find((s) => s.identityId === focus?.id && s.favorite) ?? theirs(sessions) ?? sessions[0];
  const script = theirs(scripts) ?? scripts[0], recorded = script && takes.some((t) => t.scriptId === script.id);
  const next = routines.map((r) => ({ r, at: nextTime(r) })).filter((x): x is { r: (typeof routines)[number]; at: Date } => x.at !== null).sort((a, b) => +a.at - +b.at)[0];
  const listened = daysListened(plays);
  return (
    <InTab.Provider value>
      <Screen>
        <Header over={greeting} title={focus ? "Who are you becoming today?" : "Hear the person you’re becoming."} action={<IconButton testID="settings" icon="gearshape" label="Settings" onPress={() => n.navigate("Settings")} />} />
        {!focus ? (
          <Card style={{ alignItems: "center", gap: 16, paddingVertical: 32 }}>
            <Voiceprint size={150} seed="become" />
            <Text tone="soft" style={{ textAlign: "center" }}>Start with someone you already are on your best days. A few questions, in your own words.</Text>
            <View style={{ alignSelf: "stretch" }}><Button testID="first-identity" title="Create your first identity" onPress={() => n.navigate("EditIdentity", {})} /></View>
          </Card>
        ) : (
          <Card style={{ gap: 16, paddingVertical: 24 }}>
            <View style={{ alignItems: "center", gap: 12 }}>
              <Voiceprint size={150} peaks={session?.identityId === focus.id ? session.peaks : undefined} seed={focus.name} />
              <Text size="title" style={{ textAlign: "center" }}>{focus.name}</Text>
              {focus.traits.length ? <Text size="note" tone="soft" style={{ textAlign: "center" }}>{focus.traits.join("  ·  ")}</Text> : null}
            </View>
            {session?.identityId === focus.id ? <Button testID="play-primary" kind="voice" icon="play.fill" title={`Listen, ${clock(session.seconds)}`} onPress={() => listenTo(n, session)} />
              : script?.identityId !== focus.id || !script ? <Button testID="write-first" title="Write what you want to hear" onPress={() => n.navigate("NewScript", { identityId: focus.id })} />
              : recorded ? <Button title="Finish your recording" onPress={() => n.navigate("Mix", { scriptId: script.id })} />
              : <Button icon="mic.fill" title="Record it in your voice" onPress={() => n.navigate("Record", { scriptId: script.id })} />}
            <Button kind="quiet" title="Open this identity" onPress={() => n.navigate("Identity", { id: focus.id })} />
          </Card>
        )}
        {next ? <Group><Row icon="bell" title={next.r.name} detail={`${day(+next.at)}, ${time(next.at)}`} onPress={() => n.navigate("Routines")} /></Group> : sessions.length ? <Group><Row icon="bell" title="Set a time to listen" detail="A quiet reminder, on the days you choose" onPress={() => n.navigate("Routine", session ? { sessionId: session.id } : {})} /></Group> : null}
        {sessions.length ? <Section title="Recent recordings" action="All" onAction={() => n.navigate("Tabs", { screen: "Listen" })}><Group>{sessions.slice(0, 3).map((s) => <SessionRow key={s.id} session={s} />)}</Group></Section> : null}
        {identities.length ? <Section title="Make something"><Group>
          <Row testID="new-script" icon="square.and.pencil" title="New script" onPress={() => n.navigate("NewScript", { identityId: focus?.id ?? null })} />
          <Row testID="mirror" icon="person.crop.square" title="Practice in the mirror" detail="Say it to yourself, out loud" onPress={() => n.navigate("Mirror", { identityId: focus?.id ?? null })} />
          <Row testID="reflect" icon="text.quote" title="Reflect on today" detail={listened ? `You listened on ${listened} of the last 7 days` : undefined} onPress={() => n.navigate("Reflect", { identityId: focus?.id ?? null })} />
          <Row icon="person.badge.plus" title="New identity" onPress={() => n.navigate("EditIdentity", {})} />
        </Group></Section> : null}
      </Screen>
    </InTab.Provider>
  );
}

export function Identities() {
  const n = go(), identities = useList("identity"), scripts = useList("script"), sessions = useList("session"), focusId = useSetting("focus") ?? identities[0]?.id;
  return (
    <InTab.Provider value>
      <Screen>
        <Header title="Identities" action={identities.length ? <IconButton icon="plus" label="New identity" onPress={() => n.navigate("EditIdentity", {})} /> : null} />
        {!identities.length ? <Empty title="Who are you becoming?" line="An identity is a way of being you want to practice: at work, at home, under pressure." action="Create an identity" onAction={() => n.navigate("EditIdentity", {})} /> :
          identities.map((i) => {
            const made = sessions.filter((s) => s.identityId === i.id), written = scripts.filter((s) => s.identityId === i.id).length;
            return <Card key={i.id} testID={`identity-${i.name}`} onPress={() => n.navigate("Identity", { id: i.id })} label={`${i.name}${i.id === focusId ? ", current focus" : ""}`} style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
              <Voiceprint peaks={made[0]?.peaks} seed={i.name} size={72} />
              <View style={{ flex: 1, gap: 4 }}><Text size="heading">{i.name}</Text>{i.traits.length ? <Text size="note" tone="soft">{i.traits.join(", ")}</Text> : null}<Text size="small" tone={i.id === focusId ? "moss" : "soft"}>{[i.id === focusId ? "Current focus" : null, `${written} script${written === 1 ? "" : "s"}`, `${made.length} recording${made.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}</Text></View>
            </Card>;
          })}
      </Screen>
    </InTab.Provider>
  );
}

function Unfinished() {
  const n = go(), scripts = useList("script"), [files, set] = useState(unfinished), [problem, fail] = useState(""), [busy, work] = useState(false), pending = useSetting("recording");
  const file = files[0], script = scripts.find((s) => s.id === pending?.split(":")[0]) ?? scripts[0];
  if (!file || !script) return null;
  const keep = async () => {
    work(true);
    try {
      const at = pending?.split(":")[1], levels = await measure(file.uri), take = await keepTake(file.uri, levels, { scriptId: script.id, paragraph: at ? Number(at) : null, name: "Recovered recording" });
      discardUnfinished(); set([]); n.navigate("Take", { id: take.id });
    } catch (e) { fail(said(e)); } finally { work(false); }
  };
  return <Card style={{ gap: 12 }}><Text size="heading">An unfinished recording</Text><Text size="note" tone="soft">{`BECOME closed while you were recording. What you had said is still here, for “${script.title}”.`}</Text>{problem ? <Notice tone="danger">{problem}</Notice> : null}<Button busy={busy} title="Keep it" onPress={keep} /><Button kind="danger" title="Discard" onPress={() => confirm("Discard this recording?", "It cannot be brought back.", "Discard", () => { discardUnfinished(); set([]); })} /></Card>;
}
export function Studio() {
  const n = go(), scripts = useList("script"), takes = useList("take"), sessions = useList("session"), identities = useList("identity"), [find, setFind] = useState("");
  const wanted = find.trim().toLowerCase(), shown = wanted ? scripts.filter((s) => `${s.title} ${s.body}`.toLowerCase().includes(wanted)) : scripts;
  return (
    <InTab.Provider value>
      <Screen>
        <Header title="Studio" action={scripts.length ? <IconButton testID="studio-new" icon="square.and.pencil" label="New script" onPress={() => n.navigate("NewScript", {})} /> : null} />
        <Unfinished />
        {!scripts.length ? <Empty title="Write it. Say it. Hear it." line="Every recording begins with words that sound like you. Write your own, or start from a draft." action="New script" onAction={() => n.navigate("NewScript", {})} /> : <>
          {scripts.length > 6 ? <Field placeholder="Find a script" value={find} onChangeText={setFind} clearButtonMode="while-editing" returnKeyType="search" /> : null}
          {shown.length ? <Group>{shown.map((s) => {
            const voices = takes.filter((t) => t.scriptId === s.id).length, made = sessions.filter((x) => x.scriptId === s.id).length;
            return <Row key={s.id} title={s.title} icon={made ? "checkmark.circle" : voices ? "waveform" : "doc.text"} detail={[identities.find((i) => i.id === s.identityId)?.name, MODES[s.mode].name, made ? `${made} recording${made === 1 ? "" : "s"}` : voices ? "Voice recorded" : s.body.trim() ? about(readingSeconds(s.body)) : "Empty"].filter(Boolean).join(" · ")} onPress={() => n.navigate("Script", { id: s.id })} />;
          })}</Group> : <Text tone="soft">No script contains those words.</Text>}
        </>}
      </Screen>
    </InTab.Provider>
  );
}

export function Listen() {
  const n = go(), sessions = useList("session"), playlists = useList("playlist"), plays = useList("play"), routines = useList("routine"), [view, setView] = useState<"all" | "favorites">("all"), [name, setName] = useState<string | null>(null);
  const shown = view === "all" ? sessions : sessions.filter((s) => s.favorite);
  const recent = useMemo(() => [...new Set(plays.map((p) => p.sessionId))].map((id) => sessions.find((s) => s.id === id)).filter((s): s is Session => Boolean(s)).slice(0, 3), [plays, sessions]);
  return (
    <InTab.Provider value>
      <Screen>
        <Header title="Listen" />
        {!sessions.length ? <Empty title="Your voice will live here" line="Finished recordings play offline, with the screen locked, for as long as you keep them." action="Go to Studio" onAction={() => n.navigate("Tabs", { screen: "Studio" })} /> : <>
          {recent.length > 1 ? <Section title="Recently played" action="History" onAction={() => n.navigate("History")}><Group>{recent.map((s) => <SessionRow key={s.id} session={s} />)}</Group></Section> : null}
          <Section title="Recordings">
            <Chips label="Show" value={view} onChange={setView} options={[{ id: "all", name: "All" }, { id: "favorites", name: "Favorites" }]} />
            {shown.length ? <Group>{shown.map((s, i) => <SessionRow key={s.id} session={s} queue={shown.slice(i + 1)} detail={[clock(s.seconds), AMBIENCES.find((a) => a.id === s.mix.ambience)?.name].join(" · ")} />)}</Group> : <Text tone="soft">Tap the heart while listening to keep a recording here.</Text>}
          </Section>
          <Section title="Playlists">
            {playlists.length ? <Group>{playlists.map((p) => <Row key={p.id} icon="music.note.list" title={p.name} detail={`${p.sessionIds.length} recording${p.sessionIds.length === 1 ? "" : "s"}`} onPress={() => n.navigate("Playlist", { id: p.id })} />)}</Group> : null}
            {name === null ? <Button kind="secondary" icon="plus" title="New playlist" onPress={() => setName("")} /> : <><Field autoFocus label="Playlist name" value={name} onChangeText={setName} maxLength={60} returnKeyType="done" /><Button title="Create playlist" disabled={!name.trim()} onPress={async () => { const p = await db().add("playlist", { name: name.trim(), sessionIds: [] }); setName(null); n.navigate("Playlist", { id: p.id }); }} /><Button kind="quiet" title="Cancel" onPress={() => setName(null)} /></>}
          </Section>
          <Section title="Routines"><Group><Row icon="bell" title={routines.length ? "Your routines" : "Set a time to listen"} detail={routines[0] ? `${routines[0].name} · ${daysLabel(routines[0].days)}` : "Morning, before a meeting, or at night"} onPress={() => n.navigate("Routines")} />{plays.length ? <Row icon="clock" title="Listening history" onPress={() => n.navigate("History")} /> : null}</Group></Section>
        </>}
      </Screen>
    </InTab.Provider>
  );
}
