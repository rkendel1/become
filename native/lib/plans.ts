/** Subscriptions, through StoreKit 2. The App Store is the only authority: nothing about a plan is written down here. */
import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import type { ProductSubscription } from "expo-iap";
import { allows, entitlement, NOTHING, PRODUCTS, type Entitlement, type Feature, type Tier } from "../../shared/plans";
import { db } from "./db";

const iap = () => require("expo-iap") as typeof import("expo-iap");
/** Only the Simulator tests are built with this. They choose a plan in their data, since a Simulator has no store. */
const TESTING = process.env.EXPO_PUBLIC_BECOME_TEST_PLANS === "1";
const ids = PRODUCTS.map((p) => p.id);
export interface Plans { /** False until the App Store has answered once. */ known: boolean; entitlement: Entitlement; products: ProductSubscription[]; problem: string | null; buying: string | null; /** Waiting for a parent or a bank. */ pending: boolean }
let now: Plans = { known: false, entitlement: NOTHING, products: [], problem: null, buying: null, pending: false };
const listeners = new Set<() => void>();
const set = (more: Partial<Plans>) => { now = { ...now, ...more }; for (const l of listeners) l(); };
export const usePlans = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => now);
export const tier = (p: Plans = now): Tier => (TESTING && (db().setting("test.tier") as Tier | null)) || p.entitlement.tier;
export const useAllowed = (feature: Feature) => allows(tier(usePlans()), feature);

let connected: Promise<unknown> | undefined;
async function connect() {
  const s = iap();
  connected ??= (async () => {
    await s.initConnection();
    s.purchaseUpdatedListener((purchase) => { void (async () => {
      // StoreKit hands over only purchases whose signature it has checked. Finish it, then ask again what is owned.
      if (purchase.purchaseState === "pending") { set({ pending: true, buying: null }); return; }
      await s.finishTransaction({ purchase, isConsumable: false }); set({ pending: false, buying: null }); await refresh();
    })().catch(() => set({ buying: null, problem: "Your purchase went through, but BECOME could not confirm it yet. Try Restore purchases." })); });
    s.purchaseErrorListener((e) => set({ buying: null, pending: e.code === "deferred-payment", problem: e.code === "user-cancelled" || e.code === "deferred-payment" ? null : "The App Store could not complete that. You have not been charged by BECOME." }));
  })().catch((e) => { connected = undefined; throw e; });
  await connected;
  return s;
}
/** Ask the App Store what is owned now. Offline, StoreKit answers from what it last verified. */
export async function refresh() {
  try {
    const s = await connect(), active = await s.getActiveSubscriptions(ids);
    set({ known: true, entitlement: entitlement(active.map((a) => ({ productId: a.productId, active: a.isActive, expires: a.expirationDateIOS ?? null, grace: a.renewalInfoIOS?.gracePeriodExpirationDate ?? null, retrying: a.renewalInfoIOS?.isInBillingRetry ?? null, renews: a.renewalInfoIOS?.willAutoRenew ?? null, next: a.renewalInfoIOS?.autoRenewPreference ?? null })), Date.now()) });
  } catch { /* What was known stays; the next look asks again. */ set({ known: true }); }
}
export async function loadProducts() {
  try { const s = await connect(), found = (await s.fetchProducts({ skus: ids, type: "subs" })) ?? []; set({ products: found as ProductSubscription[], problem: null }); }
  catch { set({ problem: "Prices could not be loaded. Check your connection and try again." }); }
}
export async function buy(id: string) {
  set({ buying: id, problem: null });
  try { await (await connect()).requestPurchase({ type: "subs", request: { apple: { sku: id } } }); }
  catch (e) { set({ buying: null, ...((e as { code?: string }).code === "user-cancelled" ? {} : { problem: "The App Store could not complete that. You have not been charged by BECOME." }) }); }
}
export async function restorePurchases() { await (await connect()).restorePurchases(); await refresh(); return now.entitlement; }
export async function manage() { await (await connect()).deepLinkToSubscriptions({}); await refresh(); }
/** Look when the app opens and each time it comes back: a plan can end, renew or change while it is away. */
export function watchPlans() {
  void refresh();
  const s = AppState.addEventListener("change", (state) => { if (state === "active") void refresh(); });
  return () => s.remove();
}
