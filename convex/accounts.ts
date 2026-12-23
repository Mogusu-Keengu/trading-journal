import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation } from "./_generated/server";
import { ownedAccount, requireUser } from "./model";

const rules = v.union(
  v.object({ profitTarget: v.optional(v.number()), maxDailyLoss: v.optional(v.number()), maxTotalLoss: v.optional(v.number()) }),
  v.null()
);
const accountType = v.union(v.literal("live"), v.literal("demo"), v.literal("prop"));

/**
 * The browser generates the API key and sends only its SHA-256 hash, so the key never reaches the database
 * and is shown to you exactly once.
 */
export const create = mutation({
  args: {
    name: v.string(),
    login: v.optional(v.union(v.number(), v.null())),
    server: v.optional(v.string()),
    type: accountType,
    currency: v.string(),
    startBalance: v.number(),
    color: v.string(),
    rules: v.optional(rules),
    apiKeyHash: v.string(),
    apiKeyPrefix: v.string(),
  },
  handler: async (ctx, a) => {
    const userId = await requireUser(ctx);
    if (!/^[0-9a-f]{64}$/.test(a.apiKeyHash)) throw new ConvexError("Invalid key hash");
    const name = a.name.trim().slice(0, 60);
    if (!name) throw new ConvexError("Name is required");
    return await ctx.db.insert("accounts", {
      userId,
      name,
      login: a.login ?? undefined,
      server: a.server || undefined,
      type: a.type,
      currency: a.currency || "USD",
      startBalance: a.startBalance,
      color: a.color,
      rules: a.rules ?? null,
      enabled: true,
      apiKeyHash: a.apiKeyHash,
      apiKeyPrefix: a.apiKeyPrefix.slice(0, 8),
      balance: a.startBalance,
      equity: a.startBalance,
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("accounts"),
    name: v.optional(v.string()),
    login: v.optional(v.union(v.number(), v.null())),
    server: v.optional(v.string()),
    type: v.optional(accountType),
    currency: v.optional(v.string()),
    startBalance: v.optional(v.number()),
    color: v.optional(v.string()),
    rules: v.optional(rules),
    enabled: v.optional(v.boolean()),
  },
  handler: async (ctx, { id, ...patch }) => {
    const userId = await requireUser(ctx);
    await ownedAccount(ctx, userId, id);
    const clean: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(patch)) {
      if (val === undefined) continue;
      clean[k] = k === "login" && val === null ? undefined : val; // undefined removes the field
    }
    await ctx.db.patch(id, clean);
    return null;
  },
});

export const rotateKey = mutation({
  args: { id: v.id("accounts"), apiKeyHash: v.string(), apiKeyPrefix: v.string() },
  handler: async (ctx, { id, apiKeyHash, apiKeyPrefix }) => {
    const userId = await requireUser(ctx);
    await ownedAccount(ctx, userId, id);
    if (!/^[0-9a-f]{64}$/.test(apiKeyHash)) throw new ConvexError("Invalid key hash");
    await ctx.db.patch(id, { apiKeyHash, apiKeyPrefix: apiKeyPrefix.slice(0, 8) });
    return null;
  },
});

export const remove = mutation({
  args: { id: v.id("accounts") },
  handler: async (ctx, { id }) => {
    const userId = await requireUser(ctx);
    await ownedAccount(ctx, userId, id);
    await ctx.db.delete(id); // the account disappears at once; its data is purged in chunks
    await ctx.scheduler.runAfter(0, internal.accounts.purge, { accountId: id });
    return null;
  },
});

// Deletes an account's rows 500 at a time so a big history never hits Convex's per-function limits.
export const purge = internalMutation({
  args: { accountId: v.id("accounts") },
  handler: async (ctx, { accountId }) => {
    const trades = await ctx.db.query("trades").withIndex("by_account_position", (q) => q.eq("accountId", accountId)).take(400);
    for (const t of trades) await ctx.db.delete(t._id);
    const ops = await ctx.db.query("balanceOps").withIndex("by_account_ticket", (q) => q.eq("accountId", accountId)).take(200);
    for (const o of ops) await ctx.db.delete(o._id);
    const open = await ctx.db.query("openPositions").withIndex("by_account", (q) => q.eq("accountId", accountId)).take(100);
    for (const o of open) await ctx.db.delete(o._id);
    if (trades.length === 400 || ops.length === 200 || open.length === 100) {
      await ctx.scheduler.runAfter(0, internal.accounts.purge, { accountId });
    }
  },
});
