// Deterministic demo data generator so the dashboard can be explored before connecting MT5.

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SYMBOLS = [
  { sym: 'XAUUSD', price: 2650, mult: 100, sl: 6, digits: 2, w: 5 },
  { sym: 'BTCUSD', price: 97000, mult: 1, sl: 900, digits: 2, w: 3 },
  { sym: 'EURUSD', price: 1.085, mult: 100000, sl: 0.002, digits: 5, w: 2 },
  { sym: 'GBPUSD', price: 1.27, mult: 100000, sl: 0.0024, digits: 5, w: 1 },
  { sym: 'NAS100', price: 21000, mult: 1, sl: 90, digits: 1, w: 2 },
  { sym: 'US30', price: 43500, mult: 1, sl: 150, digits: 1, w: 1 },
];

const SETUPS = ['Breakout', 'Pullback', 'Reversal', 'Range fade', 'News spike', 'Trend continuation'];
const SETUP_EDGE = { Breakout: 0.5, Pullback: 0.58, Reversal: 0.42, 'Range fade': 0.48, 'News spike': 0.4, 'Trend continuation': 0.6 };
const TAGS = ['A+ setup', 'London open', 'NY open', 'High impact news', 'Scaled in', 'Trailed stop', 'Counter-trend'];
const MISTAKES = ['FOMO', 'Moved stop', 'Oversized', 'Early exit', 'No setup', 'Revenge trade', 'Ignored plan', 'Late entry'];
const EMOTIONS = ['Confident', 'Calm', 'Anxious', 'FOMO', 'Greedy', 'Frustrated', 'Bored'];

const ACCOUNTS = [
  { name: 'Prime ECN - Live', login: 50123456, server: 'Prime-Live01', broker: 'Prime Markets Ltd', type: 'live', currency: 'USD', start: 10000, risk: 100, leverage: 500, color: '#4ade80', perDay: 0.9, seed: 11 },
  { name: 'Funded Challenge 100k', login: 70234111, server: 'FundedFX-Server2', broker: 'FundedFX', type: 'prop', currency: 'USD', start: 100000, risk: 500, leverage: 100, color: '#60a5fa', perDay: 0.55, seed: 23, rules: { profitTarget: 10, maxDailyLoss: 5, maxTotalLoss: 10 } },
  { name: 'Demo Scalping', login: 9001234, server: 'Prime-Demo', broker: 'Prime Markets Ltd', type: 'demo', currency: 'USD', start: 5000, risk: 40, leverage: 500, color: '#fbbf24', perDay: 0.7, seed: 37 },
];

const id = () => Math.random().toString(16).slice(2, 14);
const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;

export function generateDemo(days = 75) {
  const now = Date.now();
  const accounts = [];
  const trades = [];
  const balanceOps = [];
  const open = [];
  const journal = {};

  ACCOUNTS.forEach((cfg, ai) => {
    const r = rng(cfg.seed * 7919);
    const accId = 'demo-' + ai;
    const startT = now - days * 86400000;
    let net = 0;

    balanceOps.push({ id: `${accId}:b0`, accountId: accId, ticket: 1, time: new Date(startT).toISOString(), amount: cfg.start, type: 'deposit', comment: 'Initial deposit', demo: true });

    for (let d = days; d >= 0; d--) {
      const dayStart = new Date(now - d * 86400000);
      dayStart.setUTCHours(0, 0, 0, 0);
      const dow = dayStart.getUTCDay();
      const weekend = dow === 0 || dow === 6;
      if (weekend && r() > 0.12) continue;
      if (!weekend && r() > cfg.perDay + 0.25) continue;
      const nTrades = r() < 0.65 ? 1 : r() < 0.7 ? 2 : 3;
      for (let k = 0; k < nTrades; k++) {
        // weekends: crypto only
        const pool = weekend ? SYMBOLS.filter((s) => s.sym === 'BTCUSD') : SYMBOLS;
        const tw = pool.reduce((a, s) => a + s.w, 0);
        let pick = r() * tw;
        const S = pool.find((s) => (pick -= s.w) <= 0) || pool[0];
        const setup = SETUPS[Math.floor(r() * SETUPS.length)];
        const dir = r() < 0.5 ? 1 : -1;
        const hour = r() < 0.4 ? 7 + Math.floor(r() * 5) : r() < 0.7 ? 13 + Math.floor(r() * 5) : Math.floor(r() * 24);
        const openT = dayStart.getTime() + hour * 3600000 + Math.floor(r() * 3600000);
        const durMin = Math.max(3, Math.round(-Math.log(1 - r()) * 70));
        let closeT = openT + durMin * 60000 + Math.floor(r() * 60000);
        if (closeT > now - 120000) continue;

        const win = r() < SETUP_EDGE[setup];
        const R = win ? 0.8 + r() * r() * 3.2 + (r() < 0.25 ? 1 : 0) : -(r() < 0.8 ? 1 : 0.35 + r() * 0.5);
        const risk = cfg.risk * (0.6 + r() * 0.8);
        const vol = Math.max(0.01, round(risk / (S.sl * S.mult), 2));
        const riskReal = vol * S.sl * S.mult;
        const profit = round(R * riskReal, 2);
        const commission = cfg.type === 'prop' ? round(-vol * 5, 2) : cfg.type === 'live' ? round(-vol * 7, 2) : 0;
        const swap = durMin > 600 ? round(-r() * 2, 2) : 0;
        const netTrade = round(profit + commission + swap, 2);
        net += netTrade;

        const openPrice = round(S.price * (1 + (r() - 0.5) * 0.04), S.digits);
        const sl = round(openPrice - dir * S.sl, S.digits);
        const tp = round(openPrice + dir * S.sl * 2.2, S.digits);
        const closePrice = round(openPrice + dir * R * S.sl, S.digits);
        const mfe = round(Math.max(R, 0) * riskReal * (1.05 + r() * 0.5) + (R < 0 ? r() * 0.5 * riskReal : 0), 2);
        const mae = -round(R < 0 ? riskReal * Math.min(1, Math.abs(R) + 0.1) : r() * 0.7 * riskReal, 2);

        const t = {
          id: `${accId}:${100000 + trades.length}`,
          accountId: accId,
          ticket: 100000 + trades.length,
          symbol: S.sym,
          direction: dir === 1 ? 'Long' : 'Short',
          volume: vol,
          openTime: new Date(openT).toISOString(),
          closeTime: new Date(closeT).toISOString(),
          openPrice, closePrice, sl, tp,
          commission, swap, fee: 0, profit,
          net: netTrade,
          risk: round(riskReal, 2),
          rMultiple: round(netTrade / riskReal, 2),
          durationSec: Math.round((closeT - openT) / 1000),
          mae, mfe,
          magic: 0,
          comment: '',
          source: 'demo',
          demo: true,
          setup: r() < 0.85 ? setup : '',
          tags: r() < 0.5 ? [TAGS[Math.floor(r() * TAGS.length)]] : [],
          mistakes: !win && r() < 0.45 ? [MISTAKES[Math.floor(r() * MISTAKES.length)]] : [],
          emotion: r() < 0.5 ? EMOTIONS[Math.floor(r() * EMOTIONS.length)] : '',
          rating: r() < 0.5 ? 1 + Math.floor(r() * 5) : 0,
          notes: r() < 0.25 ? (win ? 'Waited for confirmation, entered on retest. Held to target.' : 'Entry was early - should have waited for the candle close.') : '',
          attachments: [],
        };
        trades.push(t);
      }
    }

    // a couple of floating positions on the live account
    if (ai === 0) {
      [['XAUUSD', 1], ['EURUSD', -1]].forEach(([sym, dir], i) => {
        const S = SYMBOLS.find((s) => s.sym === sym);
        const op = round(S.price * (1 + (r() - 0.5) * 0.01), S.digits);
        const cur = round(op + dir * S.sl * (0.4 + r() * 0.6) * (r() < 0.3 ? -1 : 1), S.digits);
        open.push({
          id: `${accId}:open${i}`, accountId: accId, ticket: 900000 + i, symbol: sym,
          direction: dir === 1 ? 'Long' : 'Short', volume: 0.2, openTime: new Date(now - (3 + i) * 3600000).toISOString(),
          openPrice: op, price: cur, sl: round(op - dir * S.sl, S.digits), tp: round(op + dir * S.sl * 2, S.digits),
          profit: round(dir * (cur - op) * S.mult * 0.2, 2), swap: 0, demo: true,
        });
      });
    }

    const floating = open.filter((o) => o.accountId === accId).reduce((a, o) => a + o.profit, 0);
    accounts.push({
      id: accId, name: cfg.name, login: cfg.login, server: cfg.server, broker: cfg.broker, type: cfg.type,
      currency: cfg.currency, leverage: cfg.leverage, color: cfg.color, startBalance: cfg.start,
      balance: round(cfg.start + net, 2), equity: round(cfg.start + net + floating, 2), margin: 0, freeMargin: 0, floating: round(floating, 2),
      rules: cfg.rules || null, apiKey: 'tj_demo_' + id(), lastSync: new Date(now - 20000).toISOString(),
      serverOffset: 7200, createdAt: new Date(startT).toISOString(), demo: true, enabled: true,
    });
  });

  // a handful of daily journal entries
  const byDay = {};
  trades.forEach((t) => {
    const k = t.closeTime.slice(0, 10);
    (byDay[k] ||= []).push(t);
  });
  Object.keys(byDay)
    .sort()
    .slice(-14)
    .forEach((k, i) => {
      const pnl = byDay[k].reduce((a, t) => a + t.net, 0);
      journal[k] = {
        plan: 'Bias long above the Asian high. Only A+ setups, max 2 trades, stop after 2 losses.',
        bias: i % 3 === 0 ? 'Bearish' : 'Bullish',
        review: pnl >= 0 ? 'Stuck to the plan, patient entries. Good risk management.' : 'Got impatient and took a trade before confirmation.',
        lessons: pnl >= 0 ? 'Waiting for the retest keeps paying.' : 'No trade is better than a forced trade.',
        mood: pnl >= 0 ? 4 : 2,
        followedPlan: pnl >= 0,
        grade: pnl >= 0 ? 'A' : 'C',
        updatedAt: new Date().toISOString(),
        demo: true,
      };
    });

  return { accounts, trades, balanceOps, open, journal };
}
