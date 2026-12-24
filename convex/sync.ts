import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { clientAccount, clientBalanceOp, clientOpen, clientTrade, DEFAULT_SETTINGS, requireUser } from "./model";

/**
 * Incremental download of trades: everything changed at or after `since`, oldest first.
 * The browser keeps a local copy and only calls this when you press Sync.
 */
export async function pullImpl(ctx: QueryCtx, userId: Id<"users">, since: number, limit: number) {
  const rows = await ctx.db
    .query("trades")
    .withIndex("by_user_updated", (q) => q.eq("userId", userId).gte("updatedAt", since))
    .take(limit + 1);
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  let nextSince = page.length ? page[page.length - 1].updatedAt : since;
  if (hasMore && page[0].updatedAt === page[page.length - 1].updatedAt) {
    // A whole page was written in the same millisecond (e.g. one big EA batch), so the cursor could not move.
    // Return every row of that millisecond at once and step past it.
    const x = page[0].updatedAt;
    const same = await ctx.db
      .query("trades")
      .withIndex("by_user_updated", (q) => q.eq("userId", userId).eq("updatedAt", x))
      .take(2000);
    return { trades: same.map(clientTrade), hasMore: true, nextSince: x + 1, serverTime: Date.now() };
  }
  return { trades: page.map(clientTrade), hasMore, nextSince, serverTime: Date.now() };
}

// The small tables (accounts, floating positions, deposits, journal, settings), fetched whole on every Sync.
export async function metaImpl(ctx: QueryCtx, userId: Id<"users">) {
  const accounts = await ctx.db.query("accounts").withIndex("by_user", (q) => q.eq("userId", userId)).take(100);
  const open = (
    await Promise.all(accounts.map((a) => ctx.db.query("openPositions").withIndex("by_account", (q) => q.eq("accountId", a._id)).take(100)))
  ).flat();
  const ops = (
    await Promise.all(accounts.map((a) => ctx.db.query("balanceOps").withIndex("by_account_ticket", (q) => q.eq("accountId", a._id)).take(500)))
  ).flat();
  const journalRows = await ctx.db.query("journal").withIndex("by_user_date", (q) => q.eq("userId", userId)).order("desc").take(1500);
  const journal: Record<string, unknown> = {};
  for (const j of journalRows) {
    const { _id, _creationTime, userId: _u, date, ...rest } = j;
    journal[date] = rest;
  }
  const s = await ctx.db.query("settings").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
  const settings = s
    ? { currencySymbol: s.currencySymbol, setups: s.setups, mistakes: s.mistakes, sessions: s.sessions }
    : DEFAULT_SETTINGS;
  return {
    accounts: accounts.map(clientAccount),
    open: open.map(clientOpen),
    balanceOps: ops.map(clientBalanceOp),
    journal,
    settings,
    serverTime: Date.now(),
  };
}

export const pull = query({
  args: { since: v.number(), limit: v.optional(v.number()) },
  handler: async (ctx, { since, limit }) => {
    const userId = await requireUser(ctx);
    return pullImpl(ctx, userId, since, Math.min(Math.max(limit ?? 500, 1), 1000));
  },
});

export const meta = query({
  args: {},
  handler: async (ctx) => metaImpl(ctx, await requireUser(ctx)),
});
