import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";

/* eslint-disable @typescript-eslint/no-explicit-any */
const num = (x: unknown, d = 0): number => {
  const n = Number(x);
  return Number.isFinite(n) ? n : d;
};
// MT5 sends epoch seconds in broker server time; `offSec` converts them to UTC.
const toMs = (t: unknown, offSec: number): number | null => {
  if (t == null || t === "") return null;
  if (typeof t === "number" || /^\d+$/.test(String(t))) return (Number(t) - offSec) * 1000;
  const d = Date.parse(String(t));
  return Number.isNaN(d) ? null : d;
};

// Fields owned by MT5. If none changed we skip the write, so re-sent trades cost nothing and don't trigger re-downloads.
const CORE = [
  "symbol", "direction", "volume", "openTime", "closeTime", "openPrice", "closePrice", "sl", "tp", "commission", "swap",
  "fee", "profit", "net", "risk", "rMultiple", "durationSec", "mae", "mfe", "magic", "comment",
] as const;

export const run = internalMutation({
  args: { apiKeyHash: v.string(), payload: v.any() },
  handler: async (ctx, { apiKeyHash, payload }) => {
    const acc = await ctx.db.query("accounts").withIndex("by_key", (q) => q.eq("apiKeyHash", apiKeyHash)).unique();
    if (!acc) throw new ConvexError({ status: 401, message: "invalid api key" });

    const p: any = payload && typeof payload === "object" ? payload : {};
    const info: any = p.account ?? {};
    const off = num(p.serverOffset, acc.serverOffset ?? 0);
    const now = Date.now();

    if (info.login && acc.login && acc.login !== Number(info.login)) {
      throw new ConvexError({ status: 409, message: `api key belongs to account ${acc.login}, got ${info.login}` });
    }

    // ---- account info (balance, equity, last sync) ----
    const patch: Partial<Doc<"accounts">> = { serverOffset: off, lastSync: now };
    if (info.login) patch.login = Number(info.login);
    if (info.server) patch.server = String(info.server);
    if (info.broker) patch.broker = String(info.broker);
    if (info.currency) patch.currency = String(info.currency);
    if (info.leverage) patch.leverage = num(info.leverage);
    if (info.balance != null) patch.balance = num(info.balance);
    if (info.equity != null) patch.equity = num(info.equity);
    if (info.margin != null) patch.margin = num(info.margin);
    if (info.freeMargin != null) patch.freeMargin = num(info.freeMargin);
    if (info.floating != null) patch.floating = num(info.floating);

    // ---- closed trades ----
    let upserted = 0;
    let written = 0;
    const trades: any[] = Array.isArray(p.trades) ? p.trades.slice(0, 200) : [];
    for (const x of trades) {
      const positionId = num(x.positionId ?? x.ticket, NaN);
      const openTime = toMs(x.openTime, off);
      const closeTime = toMs(x.closeTime, off);
      if (!Number.isFinite(positionId) || !x.symbol || openTime == null || closeTime == null) continue;

      const profit = num(x.profit), commission = num(x.commission), swap = num(x.swap), fee = num(x.fee);
      const net = Math.round((profit + commission + swap + fee) * 100) / 100;
      const risk = num(x.risk);
      const core: Record<string, unknown> = {
        symbol: String(x.symbol),
        direction: String(x.direction).toLowerCase().startsWith("s") ? "Short" : "Long",
        volume: num(x.volume),
        openTime, closeTime,
        openPrice: num(x.openPrice), closePrice: num(x.closePrice), sl: num(x.sl), tp: num(x.tp),
        commission, swap, fee, profit, net, risk,
        durationSec: Math.max(0, Math.round((closeTime - openTime) / 1000)),
        magic: num(x.magic),
        comment: String(x.comment ?? ""),
      };
      if (risk > 0) core.rMultiple = Math.round((net / risk) * 100) / 100;
      if (x.mae != null) core.mae = num(x.mae);
      if (x.mfe != null) core.mfe = num(x.mfe);

      const prev = await ctx.db
        .query("trades")
        .withIndex("by_account_position", (q) => q.eq("accountId", acc._id).eq("positionId", positionId))
        .first();
      upserted++;
      if (prev) {
        const same = CORE.every((k) => (prev as any)[k] === core[k]);
        if (same) continue;
        const next: Record<string, unknown> = { ...core, updatedAt: now };
        for (const k of ["rMultiple", "mae", "mfe"] as const) if (!(k in core)) next[k] = undefined; // clear stale values
        await ctx.db.patch(prev._id, next as any);
      } else {
        await ctx.db.insert("trades", {
          ...(core as any),
          userId: acc.userId,
          accountId: acc._id,
          positionId,
          source: "mt5",
          setup: "", tags: [], mistakes: [], emotion: "", rating: 0, notes: "", attachments: [],
          updatedAt: now,
        });
      }
      written++;
    }

    // ---- deposits / withdrawals ----
    const ops: any[] = Array.isArray(p.balanceOps) ? p.balanceOps.slice(0, 500) : [];
    for (const o of ops) {
      const ticket = num(o.ticket, NaN);
      const time = toMs(o.time, off);
      if (!Number.isFinite(ticket) || time == null) continue;
      const amount = num(o.amount);
      const rec = { time, amount, type: amount >= 0 ? "deposit" : "withdrawal", comment: String(o.comment ?? "") };
      const prev = await ctx.db
        .query("balanceOps")
        .withIndex("by_account_ticket", (q) => q.eq("accountId", acc._id).eq("ticket", ticket))
        .first();
      if (!prev) await ctx.db.insert("balanceOps", { userId: acc.userId, accountId: acc._id, ticket, ...rec });
      else if (prev.time !== time || prev.amount !== amount) await ctx.db.patch(prev._id, rec);
    }
    if (!acc.startBalance && ops.length) {
      const all = await ctx.db.query("balanceOps").withIndex("by_account_ticket", (q) => q.eq("accountId", acc._id)).take(500);
      const first = all.filter((o) => o.amount > 0).sort((a, b) => a.time - b.time)[0];
      if (first) patch.startBalance = first.amount;
    }

    // ---- floating positions: replaced wholesale each time ----
    if (Array.isArray(p.open)) {
      const old = await ctx.db.query("openPositions").withIndex("by_account", (q) => q.eq("accountId", acc._id)).take(200);
      for (const o of old) await ctx.db.delete(o._id);
      for (const o of p.open.slice(0, 100)) {
        const t = toMs(o.openTime, off);
        if (t == null || !o.symbol) continue;
        await ctx.db.insert("openPositions", {
          userId: acc.userId, accountId: acc._id, ticket: num(o.ticket), symbol: String(o.symbol),
          direction: String(o.direction).toLowerCase().startsWith("s") ? "Short" : "Long",
          volume: num(o.volume), openTime: t, openPrice: num(o.openPrice), price: num(o.price),
          sl: num(o.sl), tp: num(o.tp), profit: num(o.profit), swap: num(o.swap),
        });
      }
    }

    await ctx.db.patch(acc._id, patch);
    return { ok: true, accountId: acc._id as string, trades: upserted, changed: written };
  },
});
