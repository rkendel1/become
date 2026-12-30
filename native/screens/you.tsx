import { useState } from "react";
import { Alert, Linking, Share, View } from "react-native";
import Constants from "expo-constants";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";
import { PRIVACY, SUPPORT, TERMS } from "../../shared/legal";
import { QUESTIONS, type QuestionId } from "../../shared/model";
import { readable } from "../../shared/export";
import { db, eraseEverything, remove, useDoc, useList, useSetting } from "../lib/db";
import { backUp, createAccount, deleteAccount, explain, INSTANCE, restore, syncNow, useRecoveryCode } from "../lib/account";
import { tier, usePlans } from "../lib/plans";
import { PLANS } from "../../shared/plans";
import { stop } from "../lib/player";
import { clearAllReminders } from "../lib/reminders";
import type { Props } from "../nav";
import { Button, confirm, done, Empty, Field, Group, Notice, Row, said, Screen, Section, Text } from "../ui/kit";

export function Reflect({ navigation, route }: Props<"Reflect">) {
  const kept = useDoc("reflection", route.params.id), [answers, setAnswers] = useState<Partial<Record<QuestionId, string>>>(kept?.answers ?? {}), [problem, fail] = useState(""), identityId = kept?.identityId ?? route.params.identityId ?? null, identity = useDoc("identity", identityId), session = useDoc("session", kept?.sessionId ?? route.params.sessionId), script = useDoc("script", session?.scriptId);
  const said_ = Object.values(answers).some((a) => a?.trim());
  const save = async () => { try { const fields = { answers, identityId: identity?.id ?? null, sessionId: session?.id ?? null, practiceId: kept?.practiceId ?? route.params.practiceId ?? null }; if (kept) await db().patch("reflection", kept.id, fields); else await db().add("reflection", fields); done(); navigation.goBack(); } catch (e) { fail(said(e)); } };
  return (
    <Screen footer={<Button testID="save-reflection" title="Save" disabled={!said_} onPress={save} />}>
      <Text tone="soft">{`${identity ? `As ${identity.name}. ` : ""}Answer one, or several. A few words are enough.`}</Text>
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      {QUESTIONS.map((q) => <Field key={q.id} testID={`reflect-${q.id}`} label={q.text} value={answers[q.id] ?? ""} onChangeText={(t) => setAnswers((a) => ({ ...a, [q.id]: t }))} multiline minHeight={76} />)}
      {kept ? <Group>
        {script && answers.change?.trim() ? <Row icon="doc.text" title="Change the script" detail={script.title} onPress={() => navigation.navigate("Script", { id: script.id })} /> : null}
        {answers.different?.trim() || answers.where?.trim() ? <Row icon="square.and.pencil" title="Make a script from this" onPress={() => navigation.navigate("NewScript", { identityId, mode: "reflection", context: (answers.different?.trim() || answers.where!.trim()).slice(0, 400) })} /> : null}
        <Row testID="delete-reflection" icon="trash" tone="danger" title="Delete reflection" chevron={false} onPress={() => confirm("Delete this reflection?", "This cannot be undone.", "Delete", async () => { await remove("reflection", kept.id); navigation.goBack(); })} />
      </Group> : null}
    </Screen>
  );
}
export function Reflections({ navigation, route }: Props<"Reflections">) {
  const of = route.params?.identityId, list = useList("reflection").filter((r) => !of || r.identityId === of), identities = useList("identity");
  if (!list.length) return <Screen><Empty title="Nothing written yet" line="A reflection is a few honest words about a day." action="Reflect on today" onAction={() => navigation.navigate("Reflect", { identityId: of ?? null })} /></Screen>;
  return <Screen><Group>{list.map((r) => <Row key={r.id} title={new Date(r.created).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} detail={[identities.find((i) => i.id === r.identityId)?.name, QUESTIONS.map((q) => r.answers[q.id]?.trim()).filter(Boolean)[0]].filter(Boolean).join(" · ")} onPress={() => navigation.navigate("Reflect", { id: r.id })} />)}</Group></Screen>;
}

export function Settings({ navigation }: Props<"Settings">) {
  const code = useRecoveryCode(), reflections = useList("reflection").length, voices = useList("voice").length;
  const exportWords = async () => {
    const file = new File(Paths.cache, "BECOME, my words.txt");
    try { if (file.exists) file.delete(); file.create(); file.writeSync(readable(db().archive())); await Sharing.shareAsync(file.uri, { mimeType: "text/plain", UTI: "public.plain-text" }); } catch (e) { Alert.alert("Your words could not be exported", said(e)); } finally { if (file.exists) file.delete(); }
  };
  const erase = async () => {
    if (code) { try { await deleteAccount(); } catch (e) { throw new Error(`Nothing was deleted, because your account could not be deleted first. ${explain(e)}`); } }
    await stop(); await clearAllReminders(); await eraseEverything(); done(); navigation.popToTop();
  };
  return (
    <Screen>
      {INSTANCE ? <Group><Row testID="account" icon="lock.icloud" title="Account" detail={code ? "Your words are backed up, encrypted" : "Optional. An encrypted backup of your words"} onPress={() => navigation.navigate("Account")} /></Group> : null}
      <Section title="BECOME"><Group><Row testID="plans" icon="star" title="Plans" detail={PLANS[tier(usePlans())].name} onPress={() => navigation.navigate("Plans")} /><Row testID="voice" icon="waveform" title="My AI voice" detail={voices ? "Ready" : "Not set up"} onPress={() => navigation.navigate("Voice")} /></Group></Section>
      <Section title="Yours"><Group>{reflections ? <Row testID="reflections" icon="text.quote" title="Reflections" onPress={() => navigation.navigate("Reflections")} /> : null}<Row icon="bell" title="Routines" onPress={() => navigation.navigate("Routines")} /><Row testID="export" icon="square.and.arrow.up" title="Export my words" detail="Everything you have written, as text" chevron={false} onPress={exportWords} /></Group></Section>
      <Section title="About"><Group><Row testID="privacy" icon="hand.raised" title="Privacy Policy" onPress={() => navigation.navigate("Legal", { page: "privacy" })} /><Row testID="terms" icon="doc.plaintext" title="Terms of Service" onPress={() => navigation.navigate("Legal", { page: "terms" })} /><Row icon="questionmark.circle" title="Support" onPress={() => navigation.navigate("Legal", { page: "support" })} /></Group></Section>
      <Section title="Start over"><Group><Row testID="erase" icon="trash" tone="danger" title="Delete everything" detail={code ? "All words, recordings and your AI voice on this iPhone, and your account" : "All words, recordings and your AI voice on this iPhone"} chevron={false} onPress={() => confirm("Delete everything?", `Every identity, script, recording and reflection on this iPhone is deleted${code ? ", and so is your account with its backup" : ""}. This cannot be undone.${tier() === "free" ? "" : " Your subscription is not cancelled by this; do that in your Apple Account."}`, "Delete everything", erase)} /></Group></Section>
      <Text size="small" tone="faint" style={{ textAlign: "center", marginTop: 12 }}>{`BECOME ${Constants.expoConfig?.version ?? ""}\nBECOME is for reflection and practice. It is not medical or psychological care.`}</Text>
    </Screen>
  );
}

export function Account(_: Props<"Account">) {
  const code = useRecoveryCode(), at = useSetting("backup.at"), [typed, setTyped] = useState<string | null>(null), [busy, work] = useState(""), [problem, fail] = useState(""), [note, setNote] = useState("");
  const run = (name: string, go: () => Promise<string | void>) => async () => { work(name); fail(""); setNote(""); try { setNote((await go()) || ""); done(); } catch (e) { fail(explain(e)); } finally { work(""); } };
  const messages = <>{problem ? <Notice tone="danger">{problem}</Notice> : null}{note ? <Notice icon="checkmark.circle">{note}</Notice> : null}</>;
  if (!code) return (
    <Screen>
      <Text size="title">A backup only you can read</Text>
      <Text tone="soft">BECOME works without an account. If you make one, your identities, scripts and reflections are encrypted on this iPhone and a copy is kept on our server. Your voice recordings are never included.</Text>
      <Text tone="soft">There is no email address or password. You get a recovery code instead. It is the only way back in, so keep it somewhere safe.</Text>
      {messages}
      {typed === null ? <><Button testID="create-account" title="Create account" busy={busy === "create"} disabled={Boolean(busy)} onPress={run("create", async () => { await createAccount(); return "Your account is ready. Please save the recovery code now."; })} /><Button testID="have-code" kind="quiet" title="I have a recovery code" onPress={() => setTyped("")} /></>
        : <><Field testID="recovery-input" label="Recovery code" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} autoFocus multiline minHeight={76} /><Button testID="restore" title="Restore my words" busy={busy === "restore"} disabled={!typed.trim() || Boolean(busy)} onPress={run("restore", async () => { const n = await restore(typed); setTyped(null); return n ? `Restored ${n} item${n === 1 ? "" : "s"}.` : "Everything was already here."; })} /><Button kind="quiet" title="Cancel" onPress={() => setTyped(null)} /></>}
      <Text size="small" tone="soft">By creating an account you agree to the Terms of Service and Privacy Policy in Settings.</Text>
    </Screen>
  );
  return (
    <Screen>
      {messages}
      <Section title="Recovery code"><Text testID="recovery-code" selectable size="heading" style={{ letterSpacing: 1, lineHeight: 34 }}>{code}</Text><Text size="note" tone="soft">Anyone with this code can read your backup. Without it, nobody can, including us.</Text><Button kind="secondary" icon="square.and.arrow.up" title="Save the code" onPress={() => Share.share({ message: `BECOME recovery code\n${code}` })} /></Section>
      <Section title="Backup"><Text tone="soft">{at ? `Last saved ${new Date(Number(at)).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}. Changes are saved when you leave the app.` : "Not saved yet."}</Text><Button testID="backup-now" kind="secondary" title="Back up now" busy={busy === "backup"} disabled={Boolean(busy)} onPress={run("backup", async () => { try { await backUp(); } catch { await syncNow(); } return "Backed up."; })} /></Section>
      <Section title="Delete account"><Text tone="soft">Your account and its backup are deleted from our server at once. What is on this iPhone stays.</Text><View><Button testID="delete-account" kind="danger" title="Delete account" busy={busy === "delete"} disabled={Boolean(busy)} onPress={() => confirm("Delete your account?", "The account and its backup are deleted from our server immediately. The recovery code stops working. This cannot be undone.", "Delete account", run("delete", async () => { await deleteAccount(); return "Your account was deleted. Everything on this iPhone is still here."; }))} /></View></Section>
    </Screen>
  );
}

export function Legal({ route }: Props<"Legal">) {
  const page = route.params.page, doc = { privacy: PRIVACY, terms: TERMS, support: SUPPORT }[page], text = (t: string) => t.split(/(https:\/\/[^\s,]*[^\s,.]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/).map((part, i) => (i % 2 ? <Text key={i} tone="moss" accessibilityRole="link" onPress={() => void Linking.openURL(part.startsWith("https:") ? part : `mailto:${part}`)}>{part.replace("https://", "")}</Text> : part));
  return <Screen><Text testID={`legal-${page}`} size="title">{doc.title}</Text><Text size="small" tone="soft">{`Updated ${doc.updated}`}</Text><Text>{text(doc.intro)}</Text>{doc.sections.map((s) => <View key={s.heading} style={{ gap: 8, marginTop: 10 }}><Text size="heading">{s.heading}</Text>{s.text.map((t) => <Text key={t} tone="soft">{text(t)}</Text>)}</View>)}{INSTANCE ? <Button kind="quiet" title="Open on the web" onPress={() => Linking.openURL(`${INSTANCE.replace(/\/$/, "")}/${page}.html`)} /> : null}</Screen>;
}
