import { s } from "@feltdb/feltkit";
import { accounts, app, HOSTED_APP, parts } from "./app.js";
import { forgetRecordings } from "./audio.js";
import { records } from "./store.js";

/** Create the account for this key. Creating it again is not an error: a retry after a lost answer must succeed. */
export const create = app.mutation({
  access: "account.write",
  returns: s.object({ createdAt: s.number() }),
  handler: async (ctx) => {
    const owner = ctx.auth.requirePrincipal().id;
    const [existing] = await ctx.db.find(accounts, { owner });
    if (existing) return { createdAt: existing.createdAt };
    const createdAt = Date.now();
    await ctx.db.insert(accounts, { owner, createdAt });
    return { createdAt };
  },
});

/** Whether the account exists, and what it holds. */
export const status = app.query({
  access: "account.read",
  returns: s.object({ exists: s.boolean(), createdAt: s.optional(s.number()), revision: s.optional(s.number()), savedAt: s.optional(s.number()) }),
  handler: async (ctx) => {
    const owner = ctx.auth.requirePrincipal().id;
    const [account] = await ctx.db.find(accounts, { owner });
    if (!account) return { exists: false };
    const [part] = await ctx.db.find(parts, { owner }, { limit: 1 });
    return { exists: true, createdAt: account.createdAt, ...(part ? { revision: part.revision, savedAt: part.savedAt } : {}) };
  },
});

/**
 * Delete the account and everything it holds: its backup and records in one transaction, then any recordings the host kept. Immediate and permanent: no grace period, no
 * disabled state. Idempotent, so an app that lost the answer can ask again.
 */
export const remove = app.mutation({
  access: "account.write",
  returns: s.object({ deleted: s.boolean() }),
  handler: async (ctx) => {
    const owner = ctx.auth.requirePrincipal().id;
    for (const part of await ctx.db.find(parts, { owner })) await ctx.db.delete(parts, part.id);
    for (const account of await ctx.db.find(accounts, { owner })) await ctx.db.delete(accounts, account.id);
    // What the host kept for this key, for a `.app` frontend (store.ts, audio.ts): deleting the account takes it too.
    for (const record of await ctx.db.find(records, { owner })) await ctx.db.delete(records, record.id);
    if (HOSTED_APP) await forgetRecordings(ctx, owner);
    return { deleted: true };
  },
});
