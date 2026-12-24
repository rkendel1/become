/** Plans: what is free, what is not, and what it costs in the App Store's own words. Nothing is bought except in Apple's sheet. */
import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, View } from "react-native";
import { FREE_VOICE_SECONDS, needs, PLANS, PRODUCTS, saving, type Tier } from "../../shared/plans";
import { buy, loadProducts, manage, refresh, restorePurchases, tier, usePlans } from "../lib/plans";
import type { Props } from "../nav";
import { Button, Card, Group, Notice, Row, said, Screen, Section, Symbol, Text } from "../ui/kit";
import { useTheme } from "../ui/theme";

const date = (at: number) => new Date(at).toLocaleDateString(undefined, { dateStyle: "long" });
const EVERY = { month: "month", year: "year" };
export function Plans({ navigation, route }: Props<"Plans">) {
  const c = useTheme(), p = usePlans(), now = tier(p), wanted = route.params?.feature ? needs(route.params.feature) : null, [every, setEvery] = useState<"month" | "year">("month"), [loading, setLoading] = useState(true), [note, setNote] = useState(""), [problem, fail] = useState(""), [restoring, setRestoring] = useState(false);
  const load = async () => { setLoading(true); await Promise.all([loadProducts(), refresh()]); setLoading(false); };
  useEffect(() => { void load(); }, []);
  const store = (t: Tier, e: "month" | "year") => { const id = PRODUCTS.find((x) => x.tier === t && x.every === e)?.id; return p.products.find((x) => x.id === id); };
  const restore = async () => { setRestoring(true); setNote(""); fail(""); try { const e = await restorePurchases(); setNote(e.tier === "free" ? "The App Store has no active BECOME subscription for this Apple Account." : `BECOME ${PLANS[e.tier].name} is active.`); } catch (e) { fail(`Your purchases could not be checked. ${said(e)}`); } finally { setRestoring(false); } };
  const e = p.entitlement, shown = (["premium", "pro"] as const).filter((t) => !wanted || wanted === "premium" || t === "pro");
  return (
    <Screen>
      <Text testID="plans-title" size="title">{now === "free" ? "Go further, if it helps" : `You have BECOME ${PLANS[now].name}`}</Text>
      <Text tone="soft">{now === "free" ? "Writing, recording, listening, routines and reflection are free, and stay free." : e.state === "grace" ? `Apple could not take your last payment. You keep everything until ${date(e.until!)}. Please check your payment details with Apple.` : e.until ? `${e.next ? `Changes to ${PLANS[PRODUCTS.find((x) => x.id === e.next)?.tier ?? now].name} on` : e.renews === false ? "Ends on" : "Renews on"} ${date(e.until)}.` : ""}</Text>
      {p.pending ? <Notice icon="hourglass">Your purchase is waiting for approval. It starts here by itself once it is approved.</Notice> : null}
      {p.problem || problem ? <Notice tone="danger">{problem || p.problem!}</Notice> : null}
      {note ? <Notice>{note}</Notice> : null}
      <Group>{(["month", "year"] as const).map((x) => { const save = x === "year" ? saving(store("pro", "month")?.price, store("pro", "year")?.price) : null; return <Row key={x} testID={`every-${x}`} chevron={false} selected={every === x} icon={every === x ? "checkmark.circle.fill" : "circle"} title={x === "month" ? "Pay by the month" : "Pay by the year"} detail={save ? `Pro costs ${save}% less than twelve months` : undefined} onPress={() => setEvery(x)} />; })}</Group>
      {shown.map((t) => { const product = store(t, every), id = PRODUCTS.find((x) => x.tier === t && x.every === every)!.id, mine = e.productId === id && now === t; return (
        <Card key={t} testID={`plan-${t}`} style={{ gap: 12 }}>
          <View style={{ gap: 2 }}><Text size="heading">{PLANS[t].name}</Text><Text tone="soft">{PLANS[t].line}</Text></View>
          {PLANS[t].has.map((h) => <View key={h} style={{ flexDirection: "row", gap: 10 }}><Symbol name="checkmark" size={16} color={c.moss} /><Text style={{ flex: 1 }}>{h}</Text></View>)}
          {mine ? <Text tone="moss">Your plan</Text> : product ? <>
            <Text testID={`price-${t}`} size="heading">{`${product.displayPrice} a ${EVERY[every]}`}</Text>
            <Button testID={`buy-${t}`} title={now === "free" ? `Subscribe to ${PLANS[t].name}` : `Change to ${PLANS[t].name}`} busy={p.buying === id} disabled={Boolean(p.buying)} onPress={() => buy(id)} />
            <Text size="small" tone="soft">{`${product.displayPrice} is charged to your Apple Account when you confirm, and again every ${EVERY[every]} until you cancel. Cancel any time, at least a day before it renews.`}</Text>
          </> : loading ? <ActivityIndicator color={c.moss} /> : <Text testID={`no-price-${t}`} tone="soft">The App Store has not given a price, so this cannot be bought right now.</Text>}
        </Card>
      ); })}
      {!loading && !p.products.length ? <Button testID="prices-again" kind="secondary" title="Try again" onPress={load} /> : null}
      <Section title="Free, for everyone"><Card style={{ gap: 10 }}>{PLANS.free.has.map((h) => <View key={h} style={{ flexDirection: "row", gap: 10 }}><Symbol name="checkmark" size={16} color={c.moss} /><Text style={{ flex: 1 }}>{h}</Text></View>)}</Card><Text size="small" tone="soft">{`The free try of your AI voice is ${FREE_VOICE_SECONDS} seconds in all. If a plan ends, everything you made stays yours and keeps playing.`}</Text></Section>
      <Group>
        <Row testID="restore-purchases" icon="arrow.clockwise" title={restoring ? "Checking with the App Store" : "Restore purchases"} chevron={false} onPress={() => { if (!restoring) void restore(); }} />
        {now !== "free" && Platform.OS === "ios" ? <Row testID="manage-plan" icon="creditcard" title="Change or cancel" detail="In your Apple Account" onPress={() => manage().catch((x) => fail(said(x)))} /> : null}
        <Row icon="doc.plaintext" title="Terms of Service" onPress={() => navigation.navigate("Legal", { page: "terms" })} />
        <Row icon="hand.raised" title="Privacy Policy" onPress={() => navigation.navigate("Legal", { page: "privacy" })} />
      </Group>
    </Screen>
  );
}
