/**
 * BECOME's recordings, kept by the application's host: the takes and finished recordings a `.app` frontend makes
 * (extension/CONVERGENCE.md, M3). The frame has no storage of its own, so a recording's bytes go to the host's files
 * service (`ctx.services.files`, FeltKit's, on a FeltKit server and in an AppBoundry host alike). The iPhone does not use
 * these: its recordings are files beside its own FeltDB.
 *
 * Two ways in, the first preferred:
 *   - a file link (`uploadLink`, `attach`, `link`): the bytes go between the frontend and the host's file storage
 *     directly, never through a function. FeltKit's server serves links; an AppBoundry host does with object storage
 *     (`appboundry run --file-storage`, and the browser extension's own store). A recording is then one file.
 *   - parts through functions (`write`, `read`), for a host without file links: measured at about 100 KB/s through an
 *     AppBoundry guest, so it suits short recordings only.
 *
 * A part is kept as the base64 text the frontend sends, and given back as it is. The guest never decodes or encodes
 * audio: in an AppBoundry host it runs in a sandboxed JavaScript engine with a time limit per step, and decoding a part
 * there took longer than that (measured: stopped at 5,000 ms on `appboundry run`).
 *
 * A recording is named by its file name (`<uuid>.wav`, as `native/lib/db.ts` names them) and belongs to the caller who
 * wrote it. Writing a part is a replace: a retry after a lost answer writes the same part again.
 */
import { fail, s } from "@feltdb/feltkit";
import { app } from "./app.js";

/** Bytes in one part: 128 KB takes ~1 s through an AppBoundry guest, well inside its 5 s step limit (512 KB exceeded it). */
export const PART_BYTES = 128 * 1024;
const NAME = /^[A-Za-z0-9-]{1,80}\.wav$/;
const recordingName = (name: string) => { if (!NAME.test(name)) fail("INVALID_ARGUMENT", "A recording is named <id>.wav."); return name; };

type Part = { id: string; metadata?: Record<string, unknown> };
async function partsOf(ctx: { services: { files: { list(f?: { metadata?: Record<string, string | number | boolean> }): Promise<Part[]> } } }, owner: string, name?: string) {
  const parts = await ctx.services.files.list({ metadata: { kind: "become.audio", owner, ...(name ? { recording: name } : {}) } });
  return parts.filter((p) => p.metadata?.owner === owner && (!name || p.metadata?.recording === name));
}

/** Every recording `owner` has, gone: what deleting the account takes with it (feltkit/account.ts). */
export async function forgetRecordings(ctx: { services: { files: { list(f?: { metadata?: Record<string, string | number | boolean> }): Promise<Part[]>; remove(id: string): Promise<unknown> } } }, owner: string) {
  for (const p of await partsOf(ctx, owner)) await ctx.services.files.remove(p.id);
}

/** Largest recording: the most a direct upload's checksum is verified for (AppPort Services), ~6 minutes of 44.1 kHz stereo. */
export const MAX_RECORDING_BYTES = 64 * 1024 * 1024;

/** A link to upload recording `name` (`size` bytes) as one file; then `attach` it. UNAVAILABLE where the host has no file links. */
export const uploadLink = app.mutation({
  access: "store.write",
  args: { name: s.string(), size: s.number() },
  handler: async (ctx, { name, size }) => {
    const owner = ctx.auth.requirePrincipal().id;
    recordingName(name);
    if (!Number.isInteger(size) || size < 1 || size > MAX_RECORDING_BYTES) fail("INVALID_ARGUMENT", `A recording is 1 to ${MAX_RECORDING_BYTES} bytes.`);
    return ctx.services.files.uploadLink({ name, contentType: "audio/wav", maxBytes: size, metadata: { kind: "become.audio", owner, recording: name, whole: true } });
  },
});

/** The file an upload link made becomes recording `name`, replacing what was kept for it before. */
export const attach = app.mutation({
  access: "store.write",
  args: { name: s.string(), fileId: s.string() },
  returns: s.object({ size: s.number() }),
  handler: async (ctx, { name, fileId }) => {
    const owner = ctx.auth.requirePrincipal().id;
    recordingName(name);
    const file = await ctx.services.files.get(fileId);
    if (file.owner !== owner || file.metadata?.kind !== "become.audio" || file.metadata?.recording !== name || file.metadata?.whole !== true) fail("FORBIDDEN", "That upload was not made for this recording.");
    for (const old of await partsOf(ctx, owner, name)) if (old.id !== fileId) await ctx.services.files.remove(old.id);
    return { size: file.size };
  },
});

/** A short-lived link to download recording `name`, when it is kept as one file. */
export const link = app.query({
  access: "store.read",
  args: { name: s.string() },
  handler: async (ctx, { name }) => {
    const owner = ctx.auth.requirePrincipal().id;
    const file = (await partsOf(ctx, owner, recordingName(name))).find((p) => p.metadata?.whole === true);
    if (!file) fail("NOT_FOUND", "That recording is not kept as one file.");
    return ctx.services.files.link(file.id);
  },
});

/** One part of a recording: `index` of `count`, base64. Replaces a part already there. */
export const write = app.mutation({
  access: "store.write",
  args: { name: s.string(), index: s.number(), count: s.number(), data: s.string({ maxLength: Math.ceil(PART_BYTES / 3) * 4 + 4 }) },
  returns: s.object({ stored: s.number() }),
  handler: async (ctx, { name, index, count, data }) => {
    const owner = ctx.auth.requirePrincipal().id;
    recordingName(name);
    if (!Number.isInteger(count) || count < 1 || count > 4096 || !Number.isInteger(index) || index < 0 || index >= count) fail("INVALID_ARGUMENT", "index is a part of count.");
    if (!/^[A-Za-z0-9_-]*$/.test(data)) fail("INVALID_ARGUMENT", "A part is base64 (URL alphabet, no padding).");
    for (const old of await partsOf(ctx, owner, name)) if (old.metadata?.index === index) await ctx.services.files.remove(old.id);
    await ctx.services.files.upload({ name: `${name}.${index}`, contentType: "text/plain", content: data, metadata: { kind: "become.audio", owner, recording: name, index, count } });
    return { stored: Math.floor((data.length * 3) / 4) };
  },
});

/** One part, base64 (a recording kept in parts). */
export const read = app.query({
  access: "store.read",
  args: { name: s.string(), index: s.number() },
  returns: s.string(),
  handler: async (ctx, { name, index }) => {
    const owner = ctx.auth.requirePrincipal().id;
    const part = (await partsOf(ctx, owner, recordingName(name))).find((p) => p.metadata?.index === index);
    if (!part) fail("NOT_FOUND", "That part of the recording is not kept.");
    return (await ctx.services.files.read(part.id)).text();
  },
});

/** The caller's recordings: each name, and how many of its parts are kept out of how many. */
export const list = app.query({
  access: "store.read",
  returns: s.array(s.object({ name: s.string(), parts: s.number(), count: s.number(), whole: s.boolean() })),
  handler: async (ctx) => {
    const owner = ctx.auth.requirePrincipal().id;
    const byName = new Map<string, { parts: number; count: number; whole: boolean }>();
    for (const p of await partsOf(ctx, owner)) {
      const name = String(p.metadata?.recording), whole = p.metadata?.whole === true;
      // One file (a link's upload) is the whole recording, and wins over parts of it left from before.
      if (whole) { byName.set(name, { parts: 1, count: 1, whole }); continue; }
      if (byName.get(name)?.whole) continue;
      const entry = byName.get(name) ?? { parts: 0, count: Number(p.metadata?.count), whole };
      entry.parts += 1;
      byName.set(name, entry);
    }
    return [...byName].map(([name, e]) => ({ name, ...e }));
  },
});

/** A recording, gone: every part of it. */
export const remove = app.mutation({
  access: "store.write",
  args: { name: s.string() },
  returns: s.object({ removed: s.number() }),
  handler: async (ctx, { name }) => {
    const owner = ctx.auth.requirePrincipal().id;
    const parts = await partsOf(ctx, owner, recordingName(name));
    for (const p of parts) await ctx.services.files.remove(p.id);
    return { removed: parts.length };
  },
});
