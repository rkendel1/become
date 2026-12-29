/**
 * The `State` shared/store.ts needs, in the frontend of an AppBoundry `.app`: the application's own functions
 * (feltkit/store.ts, feltkit/audio.ts), over its `/api`. The frame has no storage of its own (extension/CONVERGENCE.md
 * §2, M3); the host keeps the records in its FeltDB, one transaction per commit, and the recordings in its files
 * service. Same `Store`, same screens: only where things live differs from the phone.
 *
 * Recordings: the studio reads them at any offset while it mixes, synchronously, from the app's audio folder
 * (native/lib/db.ts, `Documents/audio`). So the folder stays in memory, as the phone's is on disk: filled from the host
 * when the store opens, and every change to it sent back. A change is sent before the next commit of records, so a take
 * or recording is never committed ahead of its audio; and shortly after it happens, so a deleted recording does not
 * stay on the host until the next write.
 *
 * A recording's bytes go through a file link (FeltKit's file-link contract, with FeltKit's own client) wherever the host
 * offers links: the extension's object store, `appboundry run --file-storage`, a FeltKit server. Where it does not
 * (`audio:uploadLink` answers UNAVAILABLE), they go in parts through `audio:write`, which is slow (feltkit/audio.ts).
 *
 * `/api` is the artifact's own: on `appboundry run` this origin's HTTP API, in the extension the frame's message
 * bridge to the host. The caller is whoever the host says is signed in.
 */
import type { Operation, State } from "../../../shared/store";
import { fromBase64, toBase64 } from "../../../shared/vault";
import { FeltKitClient } from "@feltdb/feltkit/client";
import { onFileChange, preload, takeChanges } from "../file-system";

const AUDIO = "audio";
/** feltkit/audio.ts PART_BYTES. */
const PART = 128 * 1024;

async function call<T>(kind: "query" | "mutation", name: string, args: Record<string, unknown>): Promise<T> {
  const response = await fetch(`/api/${kind}/${name}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ args }) });
  const answer = (await response.json().catch(() => null)) as { ok?: boolean; value?: T; error?: { message?: string } } | null;
  if (!answer?.ok) throw Object.assign(new Error(answer?.error?.message ?? `BECOME could not reach where it keeps your words (${response.status}).`), { code: (answer?.error as { code?: string } | undefined)?.code });
  return answer.value as T;
}

/** FeltKit's client, for its file-link upload (direct to the host's store, or through the host where it has none). */
const files = new FeltKitClient({ session: "bearer" });
/** Whether the host issues file links; false once it said it does not. */
let links = true;

/** Every complete recording the host keeps, into the audio folder. A recording missing a part is left out. */
async function loadRecordings() {
  for (const { name, parts, count, whole } of await call<Array<{ name: string; parts: number; count: number; whole: boolean }>>("query", "audio:list", {})) {
    if (whole) {
      const link = await call<{ url: string }>("query", "audio:link", { name });
      const response = await fetch(files.fileUrl(link));
      if (response.ok) preload(AUDIO, name, new Uint8Array(await response.arrayBuffer()));
      continue;
    }
    if (parts !== count) continue;
    const chunks: Uint8Array[] = [];
    for (let index = 0; index < count; index++) chunks.push(fromBase64(await call<string>("query", "audio:read", { name, index })));
    const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0; for (const c of chunks) { bytes.set(c, at); at += c.length; }
    preload(AUDIO, name, bytes);
  }
}

/** Send what changed in the audio folder: a file in parts, or its removal. One at a time, in order. */
let sending: Promise<void> = Promise.resolve();
function sendRecordings(): Promise<void> {
  const run = sending.then(async () => {
    for (const { name, bytes } of takeChanges(AUDIO)) {
      if (!/\.wav$/.test(name)) continue;
      if (bytes === null) { await call("mutation", "audio:remove", { name }); continue; }
      if (links) {
        const link = await call<{ url: string }>("mutation", "audio:uploadLink", { name, size: bytes.length }).catch((error: { code?: string }) => {
          if (error.code === "UNAVAILABLE") { links = false; return null; }
          throw error;
        });
        if (link) {
          const file = await files.uploadFile(link, bytes, { name, contentType: "audio/wav" });
          await call("mutation", "audio:attach", { name, fileId: file.id });
          continue;
        }
      }
      await call("mutation", "audio:remove", { name }); // a shorter rewrite leaves no stale part behind
      const count = Math.max(1, Math.ceil(bytes.length / PART));
      for (let index = 0; index < count; index++) await call("mutation", "audio:write", { name, index, count, data: toBase64(bytes.subarray(index * PART, (index + 1) * PART)) });
    }
  });
  sending = run.catch(() => undefined);
  return run;
}
let soon: ReturnType<typeof setTimeout> | undefined;
const sendSoon = () => { clearTimeout(soon); soon = setTimeout(() => void sendRecordings().catch(() => undefined), 300); };

/** The signature of shared/feltdb-state.ts `openState`, so native/lib/db.ts opens this unchanged. Its folder is unused. */
export async function openState(_folder: string, _deleteFolder: () => void): Promise<State> {
  await loadRecordings();
  onFileChange((path) => { if (path.includes(`/${AUDIO}/`)) sendSoon(); });
  return {
    all: async (collection) => (await call<string[]>("query", "store:all", { collection })).map((v) => JSON.parse(v) as Record<string, unknown>),
    commit: async (operations: Operation[]) => {
      await sendRecordings();
      await call("mutation", "store:commit", { operations: operations.map((o) => ({ collection: o.collection, id: o.id, ...(o.value ? { value: JSON.stringify(o.value) } : {}) })) });
    },
    // Rewriting storage without deleted words is the host FeltDB's (CONVERGENCE.md M2); recordings it removes are sent.
    compact: async () => { await sendRecordings(); },
    destroy: async () => {
      await call("mutation", "store:erase", {});
      for (const { name } of await call<Array<{ name: string }>>("query", "audio:list", {})) await call("mutation", "audio:remove", { name });
    },
  };
}
