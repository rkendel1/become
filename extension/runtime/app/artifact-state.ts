/**
 * The `State` shared/store.ts needs, in the frontend of an AppBoundry `.app`: the application's own functions
 * (feltkit/store.ts), over its `/api`. The frame has no storage of its own (extension/CONVERGENCE.md §2); the host keeps
 * the records in its FeltDB, one transaction per commit. Same `Store`, same screens: only where the records live
 * differs from the phone.
 *
 * `/api` is the artifact's own: on `appboundry run` this origin's HTTP API, in the extension the frame's message
 * bridge to the host. The caller is whoever the host says is signed in.
 */
import type { Operation, State } from "../../../shared/store";

async function call<T>(kind: "query" | "mutation", name: string, args: Record<string, unknown>): Promise<T> {
  const response = await fetch(`/api/${kind}/${name}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ args }) });
  const answer = (await response.json().catch(() => null)) as { ok?: boolean; value?: T; error?: { message?: string } } | null;
  if (!answer?.ok) throw new Error(answer?.error?.message ?? `BECOME could not reach where it keeps your words (${response.status}).`);
  return answer.value as T;
}

/** The signature of shared/feltdb-state.ts `openState`, so native/lib/db.ts opens this unchanged. Its folder is unused. */
export async function openState(_folder: string, _deleteFolder: () => void): Promise<State> {
  return {
    all: async (collection) => (await call<string[]>("query", "store:all", { collection })).map((v) => JSON.parse(v) as Record<string, unknown>),
    commit: async (operations: Operation[]) => {
      await call("mutation", "store:commit", { operations: operations.map((o) => ({ collection: o.collection, id: o.id, ...(o.value ? { value: JSON.stringify(o.value) } : {}) })) });
    },
    // Rewriting storage without deleted words is the host FeltDB's (CONVERGENCE.md D1/M2); nothing to do from here.
    compact: async () => {},
    destroy: async () => { await call("mutation", "store:erase", {}); },
  };
}
