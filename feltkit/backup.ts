import { fail, s } from "@feltdb/feltkit";
import { accounts, app, parts } from "./app.js";

/** 24 parts of 30,000 characters: about 500 KB of text, far beyond years of scripts and reflections. */
const PART = 30_000;
const MAX = PART * 24;

/** Replace the backup. `base` is the revision the phone last saw: a newer one is never overwritten unseen. */
export const save = app.mutation({
  access: "backup.write",
  args: { base: s.number(), ciphertext: s.string({ minLength: 1, maxLength: MAX }) },
  returns: s.object({ revision: s.number(), savedAt: s.number() }),
  handler: async (ctx, { base, ciphertext }) => {
    const owner = ctx.auth.requirePrincipal().id;
    if (!(await ctx.db.find(accounts, { owner })).length) fail("NOT_FOUND", "This account does not exist.");
    const current = await ctx.db.find(parts, { owner });
    const revision = current[0]?.revision ?? 0;
    if (base !== revision) fail("FAILED_PRECONDITION", "The backup changed on another device. Restore it before saving.");
    for (const part of current) await ctx.db.delete(parts, part.id);
    const savedAt = Date.now();
    const count = Math.ceil(ciphertext.length / PART);
    for (let index = 0; index < count; index++) {
      await ctx.db.insert(parts, { owner, revision: revision + 1, index, count, savedAt, data: ciphertext.slice(index * PART, (index + 1) * PART) });
    }
    return { revision: revision + 1, savedAt };
  },
});

export const load = app.query({
  access: "backup.read",
  returns: s.object({ revision: s.number(), savedAt: s.optional(s.number()), ciphertext: s.optional(s.string()) }),
  handler: async (ctx) => {
    const owner = ctx.auth.requirePrincipal().id;
    if (!(await ctx.db.find(accounts, { owner })).length) fail("NOT_FOUND", "This account does not exist.");
    const found = (await ctx.db.find(parts, { owner })).sort((a, b) => a.index - b.index);
    const first = found[0];
    if (!first) return { revision: 0 };
    if (found.length !== first.count) fail("INTERNAL", "The backup is incomplete.");
    return { revision: first.revision, savedAt: first.savedAt, ciphertext: found.map((p) => p.data).join("") };
  },
});
