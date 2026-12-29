/**
 * shared/feltdb-state.ts, unchanged, with one thing added for the browser: after FeltDB commits, compacts or erases, wait
 * until its files are on disk (file-system.ts `flush`). On the phone that wait is the operating system's; in a page it
 * is IndexedDB's. The store shows a change only after this resolves, as it does on the phone.
 */
import { openState as openOnFiles } from "../../shared/feltdb-state";
import type { State } from "../../shared/store";
import { flush } from "./file-system";

export async function openState(folder: string, deleteFolder: () => void): Promise<State> {
  const state = await openOnFiles(folder, deleteFolder);
  await flush(); // opening can write: a fresh journal, or recovery of an interrupted one
  return {
    all: (collection) => state.all(collection),
    commit: async (operations) => { await state.commit(operations); await flush(); },
    compact: async () => { await state.compact(); await flush(); },
    destroy: async () => { await state.destroy(); await flush(); },
  };
}
