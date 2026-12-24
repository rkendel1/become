import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, View } from "react-native";
import { about, clock, generated, MINUTES, MODES, paragraphs, type Mode, type Script as ScriptDoc } from "../../shared/model";
import { compose, redrafted, readingSeconds, secondLook } from "../../shared/compose";
import { db, remove, useDoc, useList } from "../lib/db";
import { stop } from "../lib/player";
import type { Props } from "../nav";
import { Button, Chips, confirm, Field, Group, Notice, Row, said, Screen, Section, Text } from "../ui/kit";
import { SessionRow } from "./tabs";
import { SERIF } from "../ui/theme";

const EMPTY = { name: "", description: "", traits: [], behaviors: "", challenges: "", beliefs: "", feelings: "", situations: "", motivations: "", language: "" };
export function NewScript({ navigation, route }: Props<"NewScript">) {
  const identities = useList("identity"), [who, setWho] = useState<string>(route.params.identityId ?? (route.params.identityId === null ? "none" : db().setting("focus") ?? identities[0]?.id ?? "none"));
  const [mode, setMode] = useState<Mode>(route.params.mode ?? "identity"), [minutes, setMinutes] = useState<number>(5), [context, setContext] = useState(route.params.context ?? ""), [problem, fail] = useState(""), m = MODES[mode], identity = identities.find((i) => i.id === who);
  const make = async (draft: boolean) => {
    try {
      const made = draft && identity ? compose(identity, mode, minutes, context, Date.now() % 997) : { title: context.trim() || (identity ? `${identity.name}: ${m.name.toLowerCase()}` : "Untitled script"), body: "" };
      const script = await db().add("script", { title: made.title, identityId: identity?.id ?? null, mode, minutes, body: made.body, context: context.trim() });
      navigation.replace("Script", { id: script.id });
    } catch (e) { fail(said(e)); }
  };
  return (
    <Screen footer={<>{identity ? <Button testID="draft" title="Draft it from my answers" onPress={() => make(true)} /> : null}<Button testID="write-own" kind={identity ? "quiet" : "primary"} title="Write my own" onPress={() => make(false)} /></>}>
      <Text size="title">What do you want to hear?</Text>
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      {identities.length ? <Section title="For"><Chips label="Identity" value={who} onChange={setWho} options={[...identities.map((i) => ({ id: i.id, name: i.name })), { id: "none", name: "No identity" }]} /></Section> : <Notice>To start from a draft, create an identity first. You can always write your own.</Notice>}
      <Section title="Kind"><Group>{(Object.keys(MODES) as Mode[]).map((k) => <Row key={k} testID={`mode-${k}`} title={MODES[k].name} detail={MODES[k].line} chevron={false} selected={mode === k} icon={mode === k ? "checkmark.circle.fill" : "circle"} onPress={() => setMode(k)} />)}</Group></Section>
      {m.ask ? <Field label={m.ask} placeholder={m.hint} value={context} onChangeText={setContext} multiline={mode === "reflection"} maxLength={400} /> : null}
      <Section title="About how long"><Chips label="Length" value={minutes} onChange={setMinutes} options={MINUTES.map((n) => ({ id: n as number, name: `${n} min` }))} /></Section>
      {identity ? <Text size="small" tone="soft">The draft is assembled on your iPhone from your own answers. Nothing is sent anywhere. Change every word if you like.</Text> : null}
    </Screen>
  );
}

export function Script({ navigation, route }: Props<"Script">) {
  const script = useDoc("script", route.params.id);
  return script ? <Editor key={script.id} script={script} navigation={navigation} /> : <Screen><Text tone="soft">This script was deleted.</Text></Screen>;
}
function Editor({ script, navigation }: { script: ScriptDoc; navigation: Props<"Script">["navigation"] }) {
  const id = script.id, takes = useList("take").filter((t) => t.scriptId === id), sessions = useList("session").filter((s) => s.scriptId === id), versions = useList("version").filter((v) => v.scriptId === id).length, identity = useDoc("identity", script.identityId);
  const [title, setTitle] = useState(script.title), [body, setBody] = useState(script.body), [problem, fail] = useState("");
  // What was here when it was opened is kept as a version the first time it changes.
  const opened = useRef({ body: script.body, kept: false }), latest = useRef({ title, body }), timer = useRef<ReturnType<typeof setTimeout>>(undefined), known = useRef(script.body);
  latest.current = { title, body };
  const save = useCallback(async () => {
    clearTimeout(timer.current);
    const now = db().get("script", id), next = latest.current;
    if (!now || (now.body === next.body && now.title === (next.title.trim() || "Untitled script"))) return;
    try {
      if (now.body !== next.body && !opened.current.kept && opened.current.body.trim()) { opened.current.kept = true; await db().add("version", { scriptId: id, body: opened.current.body }); }
      known.current = next.body;
      await db().patch("script", id, { title: next.title.trim() || "Untitled script", body: next.body }); fail("");
    } catch (e) { fail(`Your last change is not saved yet. ${said(e)}`); }
  }, [id]);
  useEffect(() => { timer.current = setTimeout(() => void save(), 500); return () => clearTimeout(timer.current); }, [title, body, save]);
  useEffect(() => { const app = AppState.addEventListener("change", (s) => { if (s !== "active") void save(); }); return () => { app.remove(); void save(); }; }, [save]);
  // An earlier version was put back from its own screen.
  useEffect(() => { if (script.body !== known.current) { known.current = script.body; opened.current = { body: script.body, kept: true }; setBody(script.body); } }, [script.body]);
  const redraft = async () => {
    if (!identity) return;
    await save();
    const { count, body: other } = redrafted(identity, script, latest.current.body);
    if (other === null) return Alert.alert("No other draft yet", "Every draft from these answers has the same words. Add more to the identity, and there will be others.");
    await db().rewrite(id, other); await db().patch("script", id, { drafts: count });
  };
  const notes = secondLook(body), seconds = readingSeconds(body), count = paragraphs(body).length, then = (go: () => void) => async () => { await save(); go(); };
  return (
    <Screen footer={<><Button testID="record" icon="mic.fill" title={takes.length ? "Record again" : "Record it in your voice"} disabled={!body.trim()} onPress={then(() => navigation.navigate("Record", { scriptId: id }))} />{takes.length ? <Button testID="make" kind="secondary" title={sessions.length ? "Make another recording" : "Make your recording"} onPress={then(() => navigation.navigate("Mix", { scriptId: id }))} /> : null}</>}>
      <Field testID="script-title" accessibilityLabel="Title" placeholder="Title" value={title} onChangeText={setTitle} maxLength={80} multiline minHeight={0} scrollEnabled={false} submitBehavior="blurAndSubmit" style={{ fontFamily: SERIF, fontSize: 24, lineHeight: 31, backgroundColor: "transparent", paddingHorizontal: 0 }} />
      <Text testID="reading-time" size="note" tone="soft">{[identity?.name, MODES[script.mode].name, body.trim() ? `${about(seconds)} to read, ${count} paragraph${count === 1 ? "" : "s"}` : null].filter(Boolean).join(" · ")}</Text>
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      <Field testID="script-body" accessibilityLabel="Script" placeholder={"I …\n\nWrite as you speak. Leave an empty line where you want a pause."} value={body} onChangeText={setBody} multiline scrollEnabled={false} minHeight={260} style={{ fontFamily: SERIF, fontSize: 19, lineHeight: 30 }} />
      {body.trim() && seconds < script.minutes * 60 * 0.7 ? <Text size="small" tone="soft">{`Shorter than the ${script.minutes} minutes you had in mind. You can add more, or have it repeat when you make the recording.`}</Text> : null}
      {notes.map((n) => <Notice key={n} tone="voice" icon="lightbulb">{n}</Notice>)}
      {takes.length ? <Section title="Your voice"><Group>{takes.map((t) => <Row key={t.id} icon="waveform" title={t.name} detail={`${clock(t.end - t.start)} · ${t.paragraph === null ? "Whole script" : `Paragraph ${t.paragraph + 1}`}${generated(t) ? " · AI voice" : ""}`} onPress={then(() => navigation.navigate("Take", { id: t.id }))} />)}</Group></Section> : null}
      {sessions.length ? <Section title="Finished recordings"><Group>{sessions.map((s) => <SessionRow key={s.id} session={s} />)}</Group></Section> : null}
      <Section title="This script"><Group>
        {body.trim() ? <Row testID="speak" icon="waveform.badge.mic" title="Say it in my AI voice" detail="Without recording it" onPress={then(() => navigation.navigate("Speak", { scriptId: id }))} /> : null}
        {body.trim() ? <Row testID="mirror" icon="person.crop.square" title="Practice it in the mirror" onPress={then(() => navigation.navigate("Mirror", { identityId: script.identityId, scriptId: id }))} /> : null}
        {identity ? <Row testID="redraft" icon="arrow.triangle.2.circlepath" title="Try a different draft" detail="The words here now are kept as an earlier version" chevron={false} onPress={() => redraft().catch((e) => fail(said(e)))} /> : null}
        {versions ? <Row testID="versions" icon="clock.arrow.circlepath" title="Earlier versions" detail={`${versions} kept`} onPress={then(() => navigation.navigate("Versions", { id }))} /> : null}
        <Row icon="trash" tone="danger" title="Delete script" chevron={false} onPress={() => confirm(`Delete “${title}”?`, takes.length || sessions.length ? `Its ${takes.length} voice recording${takes.length === 1 ? "" : "s"} and ${sessions.length} finished recording${sessions.length === 1 ? "" : "s"} are deleted too. This cannot be undone.` : "This cannot be undone.", "Delete", async () => { await stop((s) => s.scriptId === id); await remove("script", id); navigation.goBack(); })} />
      </Group></Section>
    </Screen>
  );
}
export function Versions({ navigation, route }: Props<"Versions">) {
  const { id } = route.params, versions = useList("version").filter((v) => v.scriptId === id), [open, setOpen] = useState<string | null>(null), [problem, fail] = useState("");
  return <Screen><Text tone="soft">Choosing one keeps the current words as a version too.</Text>{problem ? <Notice tone="danger">{problem}</Notice> : null}{versions.map((v, i) => <View key={v.id} style={{ gap: 10 }}><Group><Row testID={`version-${i}`} title={new Date(v.created).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} detail={open === v.id ? undefined : v.body.slice(0, 120)} chevron={false} onPress={() => setOpen(open === v.id ? null : v.id)} /></Group>{open === v.id ? <><Text size="read">{v.body}</Text><Button testID="use-version" title="Use these words" onPress={async () => { try { await db().rewrite(id, v.body); navigation.popTo("Script", { id }); } catch (e) { fail(said(e)); } }} /></> : null}</View>)}</Screen>;
}
