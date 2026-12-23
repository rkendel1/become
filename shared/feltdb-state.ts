/** Opens FeltDB on a folder, for the store. The same code on the phone and in tests. */
import { open } from "@feltdb/core/db";
import { FileJsDb } from "@feltdb/core/file-db";
import type { State } from "./store.js";

export async function openState(folder: string, deleteFolder: () => void): Promise<State> {
  const start = async () => {
    // No operation history: it exists to sync and audit, and here it would only keep what someone chose to delete.
    const file = new FileJsDb(folder, { access: "exclusive", retainOperations: 0 });
    return { file, db: await open(file as unknown as Parameters<typeof open>[0]) };
  };
  let live = await start();
  return {
    all: async (collection) => (await live.db.collection(collection).all()) as Array<Record<string, unknown>>,
    commit: async (operations) => { await live.db.transaction({ operations } as Parameters<typeof live.db.transaction>[0]); },
    // Twice: the first writes a clean snapshot and keeps the old one as its backup; the second replaces that too.
    compact: async () => { await live.file.compact(); await live.file.compact(); },
    destroy: async () => { await live.db.close(); deleteFolder(); live = await start(); },
  };
}
