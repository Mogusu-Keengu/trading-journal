/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { internal } from "../convex/_generated/api";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.{ts,js}");

async function sha(text: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

const NOW = Math.floor(Date.now() / 1000);
const payload = (over: Record<string, unknown> = {}) => ({
  serverOffset: 7200,
  account: { login: 123456, server: "Test-Live", broker: "TestBroker", currency: "USD", leverage: 500, balance: 10150.5, equity: 10160.5, floating: 10, mode: "live" },
  trades: [
    { positionId: 1001, symbol: "XAUUSD", direction: "Long", volume: 0.1, openTime: NOW - 7200 + 7200, closeTime: NOW - 3600 + 7200, openPrice: 2650, closePrice: 2660, sl: 2640, tp: 2670, profit: 100, commission: -0.7, swap: 0, fee: 0, risk: 100, mae: -30, mfe: 120, magic: 0, comment: "t1" },
    { positionId: 1002, symbol: "BTCUSD", direction: "Short", volume: 0.05, openTime: NOW - 5000 + 7200, closeTime: NOW - 1000 + 7200, openPrice: 97000, closePrice: 97500, sl: 97500, tp: 0, profit: -25, commission: -0.35, swap: -0.1, fee: 0, risk: 25, mae: -25, mfe: null, magic: 0, comment: "" },
  ],
  balanceOps: [{ ticket: 1, time: NOW - 86400 * 3 + 7200, amount: 10000, comment: "deposit" }],
  open: [{ ticket: 77, symbol: "EURUSD", direction: "Long", volume: 0.2, openTime: NOW - 600 + 7200, openPrice: 1.08, price: 1.0805, sl: 1.078, tp: 1.09, profit: 10, swap: 0 }],
  ...over,
});

async function setup() {
  const t = convexTest(schema, modules);
  const key = "tj_" + "a".repeat(48);
  const hash = await sha(key);
  const { userId, accountId } = await t.mutation(internal.dev.seed, { email: "me@example.com", apiKeyHash: hash });
  return { t, hash, userId, accountId };
}

describe("ingest", () => {
  test("stores trades with UTC times, R-multiple, deposits and open positions", async () => {
    const { t, hash, userId } = await setup();
    const res = await t.mutation(internal.ingest.run, { apiKeyHash: hash, payload: payload() });
    expect(res).toMatchObject({ ok: true, trades: 2, changed: 2 });

    const page = await t.query(internal.dev.pullAs, { userId, since: 0 });
    expect(page.trades).toHaveLength(2);
    const gold = page.trades.find((x) => x.symbol === "XAUUSD")!;
    expect(gold.net).toBe(99.3);
    expect(gold.rMultiple).toBe(0.99);
    expect(gold.durationSec).toBe(3600);
    // server time was UTC+2: the stored close time must be exactly "now - 1h" in UTC
    expect(Math.abs(Date.parse(gold.closeTime) - (NOW - 3600) * 1000)).toBeLessThan(1000);
    const btc = page.trades.find((x) => x.symbol === "BTCUSD")!;
    expect(btc.mfe).toBeNull();
    expect(btc.direction).toBe("Short");

    const meta = await t.query(internal.dev.metaAs, { userId });
    expect(meta.open).toHaveLength(1);
    expect(meta.balanceOps).toHaveLength(1);
    expect(meta.accounts[0]).toMatchObject({ login: 123456, balance: 10150.5, startBalance: 10000 });
    expect(JSON.stringify(meta)).not.toContain("apiKeyHash");
  });

  test("re-sending identical trades writes nothing and keeps the Sync cursor quiet", async () => {
    const { t, hash, userId } = await setup();
    await t.mutation(internal.ingest.run, { apiKeyHash: hash, payload: payload() });
    const first = await t.query(internal.dev.pullAs, { userId, since: 0 });
    const cursor = first.nextSince;
    const again = await t.mutation(internal.ingest.run, { apiKeyHash: hash, payload: payload() });
    expect(again).toMatchObject({ trades: 2, changed: 0 });
    const delta = await t.query(internal.dev.pullAs, { userId, since: cursor + 1 });
    expect(delta.trades).toHaveLength(0);
  });

  test("a changed trade is re-sent to the browser and your notes survive", async () => {
    const { t, hash, userId } = await setup();
    await t.mutation(internal.ingest.run, { apiKeyHash: hash, payload: payload() });
    const [gold] = (await t.query(internal.dev.pullAs, { userId, since: 0 })).trades.filter((x) => x.symbol === "XAUUSD");
    await t.run(async (ctx) => {
      // pretend everything was synced to the browser a while ago
      for (const x of (await ctx.db.query("trades").collect())) {
        await ctx.db.patch(x._id, { updatedAt: Date.now() - 5000, ...(x._id === (gold.id as any) ? { notes: "keep me", setup: "Breakout" } : {}) });
      }
    });
    const p = payload();
    p.trades[0] = { ...p.trades[0], profit: 150 }; // broker corrected the profit
    const res = await t.mutation(internal.ingest.run, { apiKeyHash: hash, payload: p });
    expect(res.changed).toBe(1);
    const after = (await t.query(internal.dev.pullAs, { userId, since: Date.now() - 2000 })).trades;
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ symbol: "XAUUSD", net: 149.3, notes: "keep me", setup: "Breakout" });
  });

  test("heartbeat without trades still updates balance and open positions", async () => {
    const { t, hash, userId } = await setup();
    await t.mutation(internal.ingest.run, { apiKeyHash: hash, payload: payload() });
    await t.mutation(internal.ingest.run, {
      apiKeyHash: hash,
      payload: { serverOffset: 7200, account: { login: 123456, balance: 11000, equity: 11000 }, trades: [], open: [] },
    });
    const meta = await t.query(internal.dev.metaAs, { userId });
    expect(meta.accounts[0].balance).toBe(11000);
    expect(meta.open).toHaveLength(0);
    const page = await t.query(internal.dev.pullAs, { userId, since: 0 });
    expect(page.trades).toHaveLength(2);
  });

  test("rejects bad keys and a login that belongs to another account", async () => {
    const { t, hash } = await setup();
    await expect(t.mutation(internal.ingest.run, { apiKeyHash: "0".repeat(64), payload: payload() })).rejects.toThrow(/invalid api key/);
    await t.mutation(internal.ingest.run, { apiKeyHash: hash, payload: payload() });
    await expect(
      t.mutation(internal.ingest.run, { apiKeyHash: hash, payload: { account: { login: 999 } } })
    ).rejects.toThrow(/belongs to account 123456/);
  });

  test("HTTP endpoint: key in header, JSON body, proper status codes", async () => {
    const { t } = await setup();
    const key = "tj_" + "a".repeat(48);
    const ok = await t.fetch("/ingest", { method: "POST", headers: { "x-api-key": key, "content-type": "application/json" }, body: JSON.stringify(payload()) });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, trades: 2 });
    const noKey = await t.fetch("/ingest", { method: "POST", body: "{}" });
    expect(noKey.status).toBe(401);
    const badKey = await t.fetch("/ingest", { method: "POST", headers: { "x-api-key": "nope" }, body: "{}" });
    expect(badKey.status).toBe(401);
    const badJson = await t.fetch("/ingest", { method: "POST", headers: { "x-api-key": key }, body: "not json" });
    expect(badJson.status).toBe(400);
    const wrongLogin = await t.fetch("/ingest", { method: "POST", headers: { "x-api-key": key }, body: JSON.stringify({ account: { login: 1 } }) });
    expect(wrongLogin.status).toBe(409);
    const health = await t.fetch("/health");
    expect(health.status).toBe(200);
  });
});

describe("incremental sync", () => {
  test("pages through a large history and a second pull only returns what changed", async () => {
    const { t, hash, userId } = await setup();
    const trades = Array.from({ length: 150 }, (_, i) => ({
      positionId: 5000 + i, symbol: "EURUSD", direction: i % 2 ? "Long" : "Short", volume: 0.1,
      openTime: NOW - 100000 + i * 10 + 7200, closeTime: NOW - 99000 + i * 10 + 7200, openPrice: 1, closePrice: 1.001, sl: 0.99, tp: 0,
      profit: i % 3 ? 10 : -10, commission: 0, swap: 0, fee: 0, risk: 10,
    }));
    // EA batches: 3 requests of 50
    for (let i = 0; i < 150; i += 50) {
      await t.mutation(internal.ingest.run, { apiKeyHash: hash, payload: { serverOffset: 7200, account: { login: 123456, balance: 1, equity: 1 }, trades: trades.slice(i, i + 50) } });
    }
    const seen = new Map<string, unknown>();
    let since = 0, pages = 0;
    for (;;) {
      const page = await t.query(internal.dev.pullAs, { userId, since, limit: 40 });
      page.trades.forEach((x) => seen.set(x.id, x));
      pages++;
      since = page.nextSince;
      if (!page.hasMore || pages > 50) break;
    }
    expect(seen.size).toBe(150);
    expect(pages).toBeGreaterThanOrEqual(2);

    // nothing new: only the last row (same millisecond cursor) comes back, never the whole history
    const quiet = await t.query(internal.dev.pullAs, { userId, since });
    expect(quiet.trades.length).toBeLessThanOrEqual(50);
    expect(quiet.hasMore).toBe(false);
  });
});

describe("incremental sync (distinct timestamps)", () => {
  test("pages of 40 walk 150 trades written over time without gaps or repeats of the cursor", async () => {
    const { t, hash, userId } = await setup();
    const trades = Array.from({ length: 150 }, (_, i) => ({
      positionId: 9000 + i, symbol: "GBPUSD", direction: "Long", volume: 0.1, openTime: NOW - 5000 + 7200, closeTime: NOW - 4000 + 7200,
      openPrice: 1, closePrice: 1.1, sl: 0.9, tp: 0, profit: 5, commission: 0, swap: 0, fee: 0, risk: 5,
    }));
    for (let i = 0; i < 150; i += 50) {
      await t.mutation(internal.ingest.run, { apiKeyHash: hash, payload: { serverOffset: 7200, account: { login: 123456 }, trades: trades.slice(i, i + 50) } });
    }
    await t.run(async (ctx) => {
      let k = 0;
      for (const x of await ctx.db.query("trades").collect()) await ctx.db.patch(x._id, { updatedAt: 1_000_000 + k++ * 7 });
    });
    const ids = new Set<string>();
    let since = 0, pages = 0;
    for (;;) {
      const page = await t.query(internal.dev.pullAs, { userId, since, limit: 40 });
      page.trades.forEach((x) => ids.add(x.id));
      since = page.nextSince;
      pages++;
      if (!page.hasMore) break;
      expect(pages).toBeLessThan(20);
    }
    expect(ids.size).toBe(150);
    expect(pages).toBeGreaterThanOrEqual(4);
  });
});

describe("demo data and account deletion", () => {
  test("loads demo, then removing the account purges its trades", async () => {
    const { t, userId } = await setup();
    const r = await t.mutation(internal.dev.loadDemoAs, { userId });
    expect(r.trades).toBeGreaterThan(100);
    const meta = await t.query(internal.dev.metaAs, { userId });
    expect(meta.accounts.filter((a: any) => a.demo)).toHaveLength(3);
    expect(Object.keys(meta.journal).length).toBeGreaterThan(5);
    const page = await t.query(internal.dev.pullAs, { userId, since: 0, limit: 1000 });
    expect(page.trades.length).toBe(r.trades);

    const demoIds = meta.accounts.filter((a: any) => a.demo).map((a: any) => a.id);
    await t.run(async (ctx) => {
      for (const id of demoIds) await ctx.db.delete(id);
    });
    // run the purge the way `accounts.remove` schedules it
    for (const id of demoIds) {
      for (let i = 0; i < 5; i++) await t.mutation(internal.accounts.purge, { accountId: id });
    }
    const after = await t.query(internal.dev.pullAs, { userId, since: 0, limit: 1000 });
    expect(after.trades).toHaveLength(0);
  });
});
