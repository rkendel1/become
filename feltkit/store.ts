/**
 * BECOME's own records, kept by the application's host: the `State` that shared/store.ts needs (all, commit, compact,
 * destroy), as functions. Used where the app's screens cannot keep a FeltDB of their own: the frontend of an AppBoundry
 * `.app`, which runs in a sandbox with no storage (extension/CONVERGENCE.md, M1).
 *
 * The iPhone does not use these: it keeps its records in its own FeltDB (native/lib/db.ts). The model is the same either
 * way. `Store` decides; this only keeps what it commits, one transaction per commit, as the phone's FeltDB does.
 *
 * Each record belongs to the caller who wrote it (`owner`), so two people on one host never see each other's. A record is
 * kept as the JSON the store gave it: this layer does not interpret BECOME's kinds.
 */
import { fail, s } from "@feltdb/feltkit";
import { app } from "./app.js";

/** BECOME's record collections (shared/model.ts KINDS) and its settings: the only names a commit may write. */
const COLLECTIONS = new Set(["identity", "script", "version", "take", "session", "playlist", "play", "routine", "reflection", "practice", "voice", "setting"]);
/** Far above a year of scripts: a record is one identity, script or recording's metadata. */
const MAX_VALUE = 200_000;
/** One commit is one decision of the store: a deletion with what depends on it is the largest. */
const MAX_OPERATIONS = 2_000;

export const records = app.collection(
  "records",
  { owner: s.string(), collection: s.string(), key: s.string(), value: s.string({ maxLength: MAX_VALUE }) },
  { unique: [["owner", "collection", "key"]], indexes: [{ fields: ["owner", "collection"] }] },
);

const collectionName = (name: string) => { if (!COLLECTIONS.has(name)) fail("INVALID_ARGUMENT", `"${name}" is not one of BECOME's collections.`); return name; };

/** Every record of one collection, as the store stored it. */
export const all = app.query({
  access: "store.read",
  args: { collection: s.string() },
  returns: s.array(s.string()),
  handler: async (ctx, { collection }) => {
    const owner = ctx.auth.requirePrincipal().id;
    return (await ctx.db.find(records, { owner, collection: collectionName(collection) })).map((r) => r.value);
  },
});

/** One commit: every operation, or none. `value` absent deletes. */
export const commit = app.mutation({
  access: "store.write",
  args: { operations: s.array(s.object({ collection: s.string(), id: s.string({ minLength: 1, maxLength: 200 }), value: s.optional(s.string({ maxLength: MAX_VALUE })) })) },
  returns: s.object({ applied: s.number() }),
  handler: async (ctx, { operations }) => {
    const owner = ctx.auth.requirePrincipal().id;
    if (operations.length > MAX_OPERATIONS) fail("INVALID_ARGUMENT", `At most ${MAX_OPERATIONS} changes in one commit.`);
    for (const o of operations) {
      const collection = collectionName(o.collection);
      if (o.value !== undefined) { try { JSON.parse(o.value); } catch { fail("INVALID_ARGUMENT", "A record is JSON."); } }
      const [existing] = await ctx.db.find(records, { owner, collection, key: o.id }, { limit: 1 });
      if (o.value === undefined) { if (existing) await ctx.db.delete(records, existing.id); }
      else if (existing) await ctx.db.patch(records, existing.id, { value: o.value });
      else await ctx.db.insert(records, { owner, collection, key: o.id, value: o.value });
    }
    return { applied: operations.length };
  },
});

/**
 * Everything of the caller's, gone. Rewriting storage so deleted words leave the disk is the host's FeltDB's (on the phone,
 * `compact`); whether the host does is extension/CONVERGENCE.md D1 / M2, not something a function can do.
 */
export const erase = app.mutation({
  access: "store.write",
  returns: s.object({ deleted: s.number() }),
  handler: async (ctx) => {
    const owner = ctx.auth.requirePrincipal().id;
    const mine = await ctx.db.find(records, { owner });
    for (const r of mine) await ctx.db.delete(records, r.id);
    return { deleted: mine.length };
  },
});
