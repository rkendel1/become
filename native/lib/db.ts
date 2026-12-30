/** Opens the phone's FeltDB once, and keeps the audio folder in step with it. */
import "../feltdb/globals";
import { useSyncExternalStore } from "react";
import * as Crypto from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";
import { openState } from "../../shared/feltdb-state";
import { toPath } from "../../shared/feltdb-fs";
import { settle } from "../feltdb/fs";
import type { Kind, Kinds } from "../../shared/model";
import { Store } from "../../shared/store";

const root = () => new Directory(Paths.document, "become");
const audio = () => new Directory(Paths.document, "audio");
export const audioFile = (name: string) => new File(audio(), name);
/** Where a recording is written while it is being made. */
export const DRAFT_PREFIX = "recording-";
/** The same, in front of the mirror. One left behind by a closed app was never kept, so it goes when the app opens. */
export const PRACTICE_PREFIX = "practice-";
export const newId = () => Crypto.randomUUID();
export const random = (length: number) => Crypto.getRandomBytes(length);

let store: Store | undefined;
export async function openStore() {
  if (store) return store;
  audio().create({ intermediates: true, idempotent: true });
  settle(toPath(root().uri));
  const state = await openState(toPath(root().uri), () => root().delete());
  store = await Store.open(state, { id: newId });
  const used = store.files();
  for (const item of audio().list()) if (item instanceof File && !used.has(item.name)) item.delete();
  discardPractice();
  return store;
}
/** FeltDB would not open its files. They and the audio are kept, under another name, and the app begins again empty. */
export function setDamagedAside() {
  const aside = new Directory(Paths.document, `become-damaged-${Date.now()}`);
  aside.create();
  for (const folder of [root(), audio()]) if (folder.exists) folder.moveSync(new Directory(aside, folder.name));
}
/** The store. Screens render only once it is open (App.tsx). */
export function db() { if (!store) throw new Error("The store is not open."); return store; }

export function useList<K extends Kind>(kind: K): Array<Kinds[K]> { return useSyncExternalStore(db().subscribe, () => db().list(kind)); }
export function useDoc<K extends Kind>(kind: K, id: string | null | undefined): Kinds[K] | undefined { return useSyncExternalStore(db().subscribe, () => db().get(kind, id)); }
export function useSetting(name: string) { return useSyncExternalStore(db().subscribe, () => db().setting(name)); }

export function deleteAudio(names: Iterable<string>) { for (const name of names) { const f = audioFile(name); if (f.exists) f.delete(); } }
export async function remove(kind: Kind, id: string, options?: { withContents?: boolean }) { deleteAudio(await db().remove(kind, id, options)); }

/** Recordings that were under way when the app was closed. */
export const unfinished = () => Paths.document.list().filter((f): f is File => f instanceof File && f.name.startsWith(DRAFT_PREFIX) && f.name.endsWith(".wav") && f.size > 40_000);
export function discardUnfinished() { for (const f of Paths.document.list()) if (f instanceof File && f.name.startsWith(DRAFT_PREFIX)) f.delete(); }
export function discardPractice() { for (const f of Paths.document.list()) if (f instanceof File && f.name.startsWith(PRACTICE_PREFIX)) f.delete(); }

export async function eraseEverything() {
  discardUnfinished(); discardPractice();
  await db().erase();
  if (audio().exists) audio().delete();
  audio().create({ intermediates: true, idempotent: true });
  for (const item of Paths.document.list()) if (item instanceof Directory && item.name.startsWith("become-damaged-")) item.delete();
  for (const item of Paths.cache.list()) if (item instanceof File && /\.(wav|json)$/.test(item.name)) item.delete();
}
