/**
 * The optional account: an encrypted copy of the words (never the voice) on BECOME's FeltKit instance. The recovery
 * code stays in this iPhone's Keychain; the server gets a key derived from it, and text it cannot read.
 */
import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import * as SecureStore from "expo-secure-store";
import { fetch as streamingFetch } from "expo/fetch";
import { createNativeClient, FeltKitClientError } from "@feltdb/feltkit/native";
import { api } from "../../feltkit/_generated/api";
import { TEXT_KINDS } from "../../shared/model";
import type { Archive } from "../../shared/store";
import { accountKey, newCode, open, readCode, seal } from "../../shared/vault";
import { db, random } from "./db";

/** Empty in a build made without an instance: the app then has no account and says nothing about one. */
export const INSTANCE = process.env.EXPO_PUBLIC_FELTKIT_URL || (__DEV__ ? "http://localhost:3000" : "");
const CODE = "become.recovery-code";
const kept = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let code: string | null | undefined;
const listeners = new Set<() => void>();
const changed = () => { for (const l of listeners) l(); };
export function recoveryCode() { if (code === undefined) { try { code = SecureStore.getItem(CODE); } catch { return null; } } return code; }
export const useRecoveryCode = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, recoveryCode);

function client(as: string) {
  const key = accountKey(as);
  const send = ((url: string, init: RequestInit = {}) => { const headers = new Headers(init.headers); headers.set("x-become-account-key", key); return streamingFetch(url, { ...init, headers } as never); }) as unknown as typeof fetch;
  return createNativeClient({ url: INSTANCE, secureStore: SecureStore, fetch: send, tokenKey: "become.session" });
}
/** What to tell someone when the server cannot be asked, or says no. */
export function explain(error: unknown) {
  if (error instanceof FeltKitClientError && !["INTERNAL", "UNAVAILABLE"].includes(error.code)) return error.message;
  if (error instanceof Error && /backup|recovery code/i.test(error.message)) return error.message;
  return "BECOME could not reach its server. Everything on your iPhone is unaffected. Please try again when you are online.";
}
const remember = async (value: string | null) => { if (value) await SecureStore.setItemAsync(CODE, value, kept); else await SecureStore.deleteItemAsync(CODE); code = value; changed(); };

export async function createAccount() {
  const fresh = newCode(random);
  // Kept before the server hears of it: an account nobody holds the code to could never be deleted.
  await remember(fresh);
  try { await client(fresh).mutation(api.account.create, {}); } catch (error) { await remember(null); throw error; }
  await db().set("backup.revision", "0");
  await backUp();
}
export async function backUp() {
  const mine = recoveryCode();
  if (!mine) return;
  const text = db().textRevision, base = Number(db().setting("backup.revision") ?? 0);
  const saved = await client(mine).mutation(api.backup.save, { base, ciphertext: seal(mine, JSON.stringify(db().archive(TEXT_KINDS)), random) });
  await db().set("backup.revision", String(saved.revision));
  await db().set("backup.at", String(saved.savedAt));
  backedUp = text;
}
let backedUp = -1;
/** Bring in what the backup holds, then save the two together. */
async function bringIn(as: string) {
  const found = await client(as).query(api.backup.load, {});
  const count = found.ciphertext ? await db().merge(JSON.parse(open(as, found.ciphertext)) as Archive) : 0;
  await db().set("backup.revision", String(found.revision));
  return count;
}
export async function restore(typed: string) {
  const read = readCode(typed);
  if (!read) throw new Error("That does not look like a recovery code. It has eight groups of four characters.");
  const status = await client(read).query(api.account.status, {});
  if (!status.exists) throw new Error("There is no account with that recovery code.");
  const count = await bringIn(read);
  await remember(read);
  await backUp();
  return count;
}
export async function syncNow() {
  const mine = recoveryCode();
  if (!mine) return;
  await bringIn(mine);
  await backUp();
}
/** The account and everything it holds on the server, deleted. What is on this iPhone stays. */
export async function deleteAccount() {
  const mine = recoveryCode();
  if (!mine) return;
  await client(mine).mutation(api.account.remove, {});
  await forgetAccount();
}
export async function forgetAccount() { await remember(null); await db().set("backup.revision", null); await db().set("backup.at", null); }
/** When the app is put away with changed words, save them. Quietly: a failure leaves them for next time. */
export function backUpWhenLeaving() {
  backedUp = db().textRevision;
  const listening = AppState.addEventListener("change", (state) => { if (state === "background" && INSTANCE && recoveryCode() && backedUp !== db().textRevision) void backUp().catch(() => undefined); });
  return () => listening.remove();
}
