import { useState } from "react";
import { View } from "react-native";
import { lines, MODES, type Identity } from "../../shared/model";
import { QUALITY_NAMES } from "../../shared/compose";
import { db, remove, useDoc, useList, useSetting } from "../lib/db";
import { stop } from "../lib/player";
import type { Props } from "../nav";
import { Button, Chips, confirm, done, Field, Group, Notice, Row, said, Screen, Section, Text, Voiceprint } from "../ui/kit";
import { useTheme } from "../ui/theme";
import { SessionRow } from "./tabs";

type Words = "description" | "behaviors" | "challenges" | "beliefs" | "feelings" | "situations" | "motivations" | "language";
const STEPS: Array<{ title: string; line: string; fields: Array<{ key: Words; label: string; hint: string }> }> = [
  { title: "Who are you becoming?", line: "Give this way of being a name you would recognize.", fields: [{ key: "description", label: "In a sentence or two", hint: "I am someone who leads with calm and says what is true." }] },
  { title: "What qualities are you practicing?", line: "Choose a few. Three is plenty.", fields: [] },
  { title: "How does this person behave?", line: "Small things you could see on a video of an ordinary day. One on each line.", fields: [{ key: "behaviors", label: "What I do", hint: "I ask one more question before I decide" }, { key: "situations", label: "Where it matters most", hint: "Monday planning meeting" }] },
  { title: "What makes it hard?", line: "Name what gets in the way, and what you want to do when it does. One on each line.", fields: [{ key: "challenges", label: "When it is hard", hint: "When I feel rushed, I slow my first sentence down" }] },
  { title: "What do you believe?", line: "Only what you can say and mean today.", fields: [{ key: "beliefs", label: "What I believe", hint: "I can learn what I do not know yet" }, { key: "motivations", label: "Why this matters to me", hint: "I want my team to feel safe telling me the truth" }] },
  { title: "What does it feel like?", line: "Think of a moment you were already this person.", fields: [{ key: "feelings", label: "How it feels", hint: "I feel steady, and a little lighter" }] },
  { title: "What words sound like you?", line: "A phrase you use, something you say to a friend. The script will use them as they are.", fields: [{ key: "language", label: "My words", hint: "One thing at a time" }] },
];
const BLANK: Omit<Identity, "id" | "created" | "updated"> = { name: "", description: "", traits: [], behaviors: "", challenges: "", beliefs: "", feelings: "", situations: "", motivations: "", language: "" };

/** The guided questions. Everything after the name can be skipped, and each step is saved as you leave it. */
export function EditIdentity({ navigation, route }: Props<"EditIdentity">) {
  const c = useTheme(), single = route.params.step !== undefined;
  const [id, setId] = useState(route.params.id), [at, setAt] = useState(route.params.step ?? 0), [draft, setDraft] = useState(() => ({ ...BLANK, ...(db().get("identity", route.params.id) ?? {}) })), [own, setOwn] = useState(""), [problem, fail] = useState(""), [busy, work] = useState(false);
  const step = STEPS[at]!, last = at === STEPS.length - 1, change = (fields: Partial<Identity>) => setDraft((d) => ({ ...d, ...fields }));
  const traits = [...QUALITY_NAMES, ...draft.traits.filter((t) => !QUALITY_NAMES.includes(t))];
  const save = async () => {
    const { name, description, traits: chosen, behaviors, challenges, beliefs, feelings, situations, motivations, language } = draft, fields = { name: name.trim(), description, traits: chosen, behaviors, challenges, beliefs, feelings, situations, motivations, language };
    if (id) { await db().patch("identity", id, fields); return id; }
    const made = await db().add("identity", fields);
    if (!db().setting("focus")) await db().set("focus", made.id);
    setId(made.id);
    return made.id;
  };
  const next = async () => {
    work(true); fail("");
    try {
      const saved = await save();
      if (single) navigation.goBack(); else if (last) { done(); navigation.replace("Identity", { id: saved }); } else setAt(at + 1);
    } catch (e) { fail(said(e)); } finally { work(false); }
  };
  const addOwn = () => { const t = own.trim(); if (t && !draft.traits.some((x) => x.toLowerCase() === t.toLowerCase())) change({ traits: [...draft.traits, t[0]!.toUpperCase() + t.slice(1)] }); setOwn(""); };
  return (
    <Screen footer={<><Button testID="identity-next" title={single ? "Save" : last ? "Finish" : "Continue"} busy={busy} disabled={!draft.name.trim()} onPress={next} />{single ? null : <View style={{ flexDirection: "row", justifyContent: "space-between" }}>{at ? <Button kind="quiet" title="Back" onPress={() => setAt(at - 1)} /> : <View />}{at ? <Button testID="identity-finish" kind="quiet" title="Finish later" onPress={async () => { try { navigation.replace("Identity", { id: await save() }); } catch (e) { fail(said(e)); } }} /> : null}</View>}</>}>
      {single ? null : <View accessible accessibilityLabel={`Step ${at + 1} of ${STEPS.length}`} style={{ flexDirection: "row", gap: 5 }}>{STEPS.map((s, i) => <View key={s.title} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= at ? c.moss : c.line }} />)}</View>}
      <Text size="title">{step.title}</Text><Text tone="soft">{step.line}</Text>
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      {at === 0 ? <Field testID="identity-name" label="Name" placeholder="The calm leader" value={draft.name} onChangeText={(name) => change({ name })} maxLength={60} autoFocus={!id} returnKeyType="next" /> : null}
      {at === 1 ? <><Chips label="Qualities" value={draft.traits} options={traits.map((t) => ({ id: t, name: t }))} onChange={(t) => change({ traits: draft.traits.includes(t) ? draft.traits.filter((x) => x !== t) : [...draft.traits, t] })} /><Field label="Something else" placeholder="Playfulness" value={own} onChangeText={setOwn} onSubmitEditing={addOwn} onBlur={addOwn} maxLength={30} returnKeyType="done" /></> : null}
      {step.fields.map((f) => <Field key={f.key} testID={`identity-${f.key}`} label={f.label} placeholder={f.hint} value={draft[f.key]} onChangeText={(t) => change({ [f.key]: t })} multiline />)}
    </Screen>
  );
}

export function IdentityDetail({ navigation, route }: Props<"Identity">) {
  const identity = useDoc("identity", route.params.id), scripts = useList("script").filter((s) => s.identityId === route.params.id), sessions = useList("session").filter((s) => s.identityId === route.params.id), reflections = useList("reflection").filter((r) => r.identityId === route.params.id), first = useList("identity")[0]?.id, focus = (useSetting("focus") ?? first) === route.params.id;
  if (!identity) return <Screen><Text tone="soft">This identity was deleted.</Text></Screen>;
  const drop = (withContents: boolean) => async () => { if (withContents) await stop((s) => s.identityId === identity.id); await remove("identity", identity.id, { withContents }); if (db().setting("focus") === identity.id) await db().set("focus", null); navigation.goBack(); };
  const shown = STEPS.map((s, step) => ({ step, title: s.title, detail: step === 1 ? identity.traits.join(", ") : s.fields.flatMap((f) => lines(identity[f.key])).join(" · ") }));
  return (
    <Screen>
      <View style={{ alignItems: "center", gap: 10, paddingVertical: 8 }}><Voiceprint peaks={sessions[0]?.peaks} seed={identity.name} size={150} /><Text testID="identity-title" size="title" style={{ textAlign: "center" }}>{identity.name}</Text>{focus ? <Text size="note" tone="moss">Current focus</Text> : null}</View>
      <Button testID="write-script" title={scripts.length ? "Write another script" : "Write what you want to hear"} onPress={() => navigation.navigate("NewScript", { identityId: identity.id })} />
      {focus ? null : <Button kind="secondary" title="Make this my focus" onPress={() => db().set("focus", identity.id)} />}
      <Button testID="mirror" kind="secondary" icon="person.crop.square" title="Practice in the mirror" onPress={() => navigation.navigate("Mirror", { identityId: identity.id })} />
      {sessions.length ? <Section title="Recordings"><Group>{sessions.map((s) => <SessionRow key={s.id} session={s} />)}</Group></Section> : null}
      {scripts.length ? <Section title="Scripts"><Group>{scripts.map((s) => <Row key={s.id} title={s.title} detail={MODES[s.mode].name} icon="doc.text" onPress={() => navigation.navigate("Script", { id: s.id })} />)}</Group></Section> : null}
      <Section title="In your words"><Group>{shown.map((s) => <Row key={s.step} testID={`edit-${s.step}`} title={s.title} detail={s.detail || "Not answered yet"} onPress={() => navigation.navigate("EditIdentity", { id: identity.id, step: s.step })} />)}</Group></Section>
      <Section title="Reflections"><Group>{reflections.length ? <Row icon="text.quote" title={`${reflections.length} reflection${reflections.length === 1 ? "" : "s"}`} onPress={() => navigation.navigate("Reflections", { identityId: identity.id })} /> : null}<Row icon="square.and.pencil" title="Reflect on today" onPress={() => navigation.navigate("Reflect", { identityId: identity.id })} /></Group></Section>
      <Section title="Remove"><Group>
        <Row testID="delete-identity" tone="danger" title="Delete identity" detail="Scripts and recordings are kept. Its reflections are deleted." chevron={false} onPress={() => confirm(`Delete “${identity.name}”?`, "Its answers and reflections are deleted. Scripts and recordings are kept.", "Delete", drop(false))} />
        {scripts.length ? <Row tone="danger" title="Delete identity and everything made for it" chevron={false} onPress={() => confirm(`Delete “${identity.name}” and everything made for it?`, `${scripts.length} script${scripts.length === 1 ? "" : "s"}, with their voice recordings, and ${sessions.length} finished recording${sessions.length === 1 ? "" : "s"}. This cannot be undone.`, "Delete all", drop(true))} /> : null}
      </Group></Section>
    </Screen>
  );
}
