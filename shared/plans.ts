/**
 * What is free and what is paid, in one place. Everything BECOME 1.0 did stays free. Speech is made on the phone, so
 * using it costs nobody anything and paid plans have no meter; the free allowance is there to hear it before paying.
 */
export type Tier = "free" | "premium" | "pro";
export type Feature = "mirror.guided" | "voice";
const RANK: Record<Tier, number> = { free: 0, premium: 1, pro: 2 };
const NEEDS: Record<Feature, Tier> = { "mirror.guided": "premium", voice: "pro" };
export const allows = (tier: Tier, feature: Feature) => RANK[tier] >= RANK[NEEDS[feature]];
export const needs = (feature: Feature) => NEEDS[feature];

/** App Store Connect must have these four, in one subscription group, Pro above Premium. Prices live only there. */
const BASE = "company.boundry.become";
export const PRODUCTS: Array<{ id: string; tier: Exclude<Tier, "free">; every: "month" | "year" }> = [
  { id: `${BASE}.premium.monthly`, tier: "premium", every: "month" }, { id: `${BASE}.premium.yearly`, tier: "premium", every: "year" },
  { id: `${BASE}.pro.monthly`, tier: "pro", every: "month" }, { id: `${BASE}.pro.yearly`, tier: "pro", every: "year" },
];
export const PLANS: Record<Tier, { name: string; line: string; has: string[] }> = {
  free: { name: "Free", line: "The whole practice", has: ["Identities, scripts and earlier versions", "Recording your own voice, and mixing", "Listening, playlists, routines and reflection", "Saying your own words in the mirror", "A first try of your AI voice"] },
  premium: { name: "Premium", line: "Practice out loud", has: ["Everything in Free", "All guided mirror exercises: confidence, introductions, difficult conversations, leadership, commitments"] },
  pro: { name: "Pro", line: "Your scripts, in your voice, without recording", has: ["Everything in Premium", "Your AI voice, for every script, as often as you like"] },
};

/** What the App Store says about one subscription. StoreKit has checked Apple's signature on it before it gets here. */
export interface Purchased { productId: string; active: boolean; expires: number | null; grace?: number | null; retrying?: boolean | null; renews?: boolean | null; next?: string | null }
export interface Entitlement { tier: Tier; productId: string | null; until: number | null; /** "grace": Apple could not charge, and is still trying; access continues. */ state: "none" | "active" | "grace"; renews: boolean | null; /** A change of plan that starts when this one renews. */ next: string | null }
export const NOTHING: Entitlement = { tier: "free", productId: null, until: null, state: "none", renews: null, next: null };
export function entitlement(purchases: Purchased[], now: number): Entitlement {
  let best = NOTHING;
  for (const p of purchases) {
    const product = PRODUCTS.find((x) => x.id === p.productId), paid = (p.expires ?? 0) > now, grace = !paid && (p.grace ?? 0) > now;
    if (!product || !p.active || !(paid || grace) || RANK[product.tier] <= RANK[best.tier]) continue;
    best = { tier: product.tier, productId: p.productId, until: paid ? p.expires : p.grace!, state: grace ? "grace" : "active", renews: p.renews ?? null, next: p.next && p.next !== p.productId ? p.next : null };
  }
  return best;
}

/** Seconds of AI voice a person may make without a plan. Change it here. */
export const FREE_VOICE_SECONDS = 60;
export function voiceAllowance(tier: Tier, used: number) {
  if (allows(tier, "voice")) return { allowed: true, left: Infinity };
  const left = Math.max(0, FREE_VOICE_SECONDS - used);
  return { allowed: left > 0, left };
}
/** How much a year saves over twelve months, in whole percent, from the App Store's own prices; null when it does not. */
export function saving(monthly: number | null | undefined, yearly: number | null | undefined) {
  if (!monthly || !yearly) return null;
  const percent = Math.floor((1 - yearly / (monthly * 12)) * 100);
  return percent > 0 ? percent : null;
}
