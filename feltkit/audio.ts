/**
 * BECOME's recordings, kept by the application's host: the takes and finished recordings a `.app` frontend makes
 * (extension/CONVERGENCE.md, M3). The frame has no storage of its own, so a recording's bytes go to the host's files
 * service (`ctx.services.files`, FeltKit's, on a FeltKit server and in an AppBoundry host alike), in parts no larger than
 * the service accepts. The iPhone does not use these: its recordings are files beside its own FeltDB.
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

/** Bytes in one part: well under the files service's 1 MB and, as base64, under a request's 2 MB. */
export const PART_BYTES = 512 * 1024;
const NAME = /^[A-Za-z0-9-]{1,80}\.wav$/;
const recordingName = (name: string) => { if (!NAME.test(name)) fail("INVALID_ARGUMENT", "A recording is named <id>.wav."); return name; };

type Part = { id: string; metadata?: Record<string, unknown> };
async function partsOf(ctx: { services: { files: { list(f?: { metadata?: Record<string, string | number | boolean> }): Promise<Part[]> } } }, owner: string, name?: string) {
  const parts = await ctx.services.files.list({ metadata: { kind: "become.audio", owner, ...(name ? { recording: name } : {}) } });
  return parts.filter((p) => p.metadata?.owner === owner && (!name || p.metadata?.recording === name));
}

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

/** One part, base64. */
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
  returns: s.array(s.object({ name: s.string(), parts: s.number(), count: s.number() })),
  handler: async (ctx) => {
    const owner = ctx.auth.requirePrincipal().id;
    const byName = new Map<string, { parts: number; count: number }>();
    for (const p of await partsOf(ctx, owner)) {
      const name = String(p.metadata?.recording), entry = byName.get(name) ?? { parts: 0, count: Number(p.metadata?.count) };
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
