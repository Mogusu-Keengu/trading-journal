import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { mutation, type MutationCtx } from "./_generated/server";
import { requireUser } from "./model";
// @ts-ignore plain JS generator of sample data
import { generateDemo } from "./demoData.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function removeDemoImpl(ctx: MutationCtx, userId: Id<"users">) {
  const accounts = await ctx.db.query("accounts").withIndex("by_user", (q) => q.eq("userId", userId)).take(100);
  for (const a of accounts.filter((x) => x.demo)) {
    await ctx.db.delete(a._id);
    await ctx.scheduler.runAfter(0, internal.accounts.purge, { accountId: a._id });
  }
  const journal = await ctx.db.query("journal").withIndex("by_user_date", (q) => q.eq("userId", userId)).take(1500);
  for (const j of journal) if (j.demo) await ctx.db.delete(j._id);
}

export async function loadDemoImpl(ctx: MutationCtx, userId: Id<"users">) {
  await removeDemoImpl(ctx, userId);
  const d = generateDemo() as { accounts: any[]; trades: any[]; balanceOps: any[]; open: any[]; journal: Record<string, any> };
  const ids = new Map<string, Id<"accounts">>();
  const now = Date.now();

  for (const a of d.accounts) {
    const id = await ctx.db.insert("accounts", {
      userId, name: a.name, login: a.login, server: a.server, broker: a.broker, type: a.type, currency: a.currency,
      startBalance: a.startBalance, color: a.color, rules: a.rules ?? null, enabled: true, leverage: a.leverage,
      apiKeyHash: "demo-" + Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2), // can never match a real key
      apiKeyPrefix: "demo", balance: a.balance, equity: a.equity, floating: a.floating, margin: 0, freeMargin: 0,
      lastSync: now, serverOffset: 0, demo: true,
    });
    ids.set(a.id, id);
  }
  for (const t of d.trades) {
    await ctx.db.insert("trades", {
      userId, accountId: ids.get(t.accountId)!, positionId: t.ticket, symbol: t.symbol, direction: t.direction, volume: t.volume,
      openTime: Date.parse(t.openTime), closeTime: Date.parse(t.closeTime), openPrice: t.openPrice, closePrice: t.closePrice,
      sl: t.sl, tp: t.tp, commission: t.commission, swap: t.swap, fee: t.fee, profit: t.profit, net: t.net, risk: t.risk,
      rMultiple: t.rMultiple, durationSec: t.durationSec, mae: t.mae, mfe: t.mfe, magic: 0, comment: "", source: "demo", demo: true,
      setup: t.setup, tags: t.tags, mistakes: t.mistakes, emotion: t.emotion, rating: t.rating, notes: t.notes, attachments: [],
      updatedAt: now,
    });
  }
  for (const o of d.balanceOps) {
    await ctx.db.insert("balanceOps", { userId, accountId: ids.get(o.accountId)!, ticket: o.ticket, time: Date.parse(o.time), amount: o.amount, type: o.type, comment: o.comment });
  }
  for (const o of d.open) {
    await ctx.db.insert("openPositions", {
      userId, accountId: ids.get(o.accountId)!, ticket: o.ticket, symbol: o.symbol, direction: o.direction, volume: o.volume,
      openTime: Date.parse(o.openTime), openPrice: o.openPrice, price: o.price, sl: o.sl, tp: o.tp, profit: o.profit, swap: o.swap,
    });
  }
  for (const [date, j] of Object.entries(d.journal)) {
    const prev = await ctx.db.query("journal").withIndex("by_user_date", (q) => q.eq("userId", userId).eq("date", date)).first();
    if (prev) continue; // never overwrite a real entry
    await ctx.db.insert("journal", { userId, date, plan: j.plan, bias: j.bias, review: j.review, lessons: j.lessons, mood: j.mood, followedPlan: j.followedPlan, grade: j.grade, demo: true, updatedAt: now });
  }
  return { trades: d.trades.length };
}

export const load = mutation({ args: {}, handler: async (ctx) => loadDemoImpl(ctx, await requireUser(ctx)) });
export const remove = mutation({
  args: {},
  handler: async (ctx) => {
    await removeDemoImpl(ctx, await requireUser(ctx));
    return null;
  },
});
