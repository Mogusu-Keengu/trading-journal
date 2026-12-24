import { dayKey, parseDayKey } from './format.js';

const sum = (a) => a.reduce((x, y) => x + y, 0);
const mean = (a) => (a.length ? sum(a) / a.length : 0);
const std = (a) => {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(sum(a.map((x) => (x - m) ** 2)) / (a.length - 1));
};

/* ------------------------------ date ranges ------------------------------ */
export const RANGES = ['Today', 'Yesterday', 'This Week', 'This Month', 'This Quarter', 'This Year', 'All Time', 'Custom'];

export function rangeBounds(range, custom, now = new Date()) {
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const today = startOfDay(now);
  const day = 86400000;
  switch (range) {
    case 'Today': return [today, new Date(+today + day)];
    case 'Yesterday': return [new Date(+today - day), today];
    case 'This Week': {
      const off = (today.getDay() + 6) % 7; // Monday start
      const s = new Date(+today - off * day);
      return [s, new Date(+s + 7 * day)];
    }
    case 'This Month': return [new Date(now.getFullYear(), now.getMonth(), 1), new Date(now.getFullYear(), now.getMonth() + 1, 1)];
    case 'This Quarter': {
      const q = Math.floor(now.getMonth() / 3) * 3;
      return [new Date(now.getFullYear(), q, 1), new Date(now.getFullYear(), q + 3, 1)];
    }
    case 'This Year': return [new Date(now.getFullYear(), 0, 1), new Date(now.getFullYear() + 1, 0, 1)];
    case 'Custom': {
      const s = custom?.from ? parseDayKey(custom.from) : new Date(0);
      const e = custom?.to ? new Date(+parseDayKey(custom.to) + day) : new Date(8.64e15);
      return [s, e];
    }
    default: return [new Date(0), new Date(8.64e15)];
  }
}

/* ------------------------------ filtering ------------------------------ */
// Sessions are defined in Kenyan time (EAT, UTC+3, no daylight saving) on the Sessions page.
export const KENYA_OFFSET_MIN = 180;
export const DEFAULT_SESSIONS = [
  { name: 'Asia', start: '03:00', end: '10:00', color: '#38bdf8' },
  { name: 'London', start: '10:00', end: '16:00', color: '#a3e635' },
  { name: 'New York', start: '16:00', end: '00:00', color: '#f59e0b' },
];
export const OFF_HOURS = 'Off-hours';
export const sessionNames = (sessions = DEFAULT_SESSIONS) => [...sessions.map((s) => s.name), OFF_HOURS];
const toMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
export const minuteOfDayKenya = (iso) => {
  const m = Math.floor(new Date(iso).getTime() / 60000) + KENYA_OFFSET_MIN;
  return ((m % 1440) + 1440) % 1440;
};
// A session belongs to the time the trade was OPENED. start == end means "all day"; start > end wraps past midnight.
export function sessionOf(iso, sessions = DEFAULT_SESSIONS) {
  const m = minuteOfDayKenya(iso);
  for (const s of sessions) {
    const a = toMin(s.start), b = toMin(s.end);
    const hit = a === b ? true : a < b ? m >= a && m < b : m >= a || m < b;
    if (hit) return s.name;
  }
  return OFF_HOURS;
}

export function applyFilters(trades, f = {}, sessions = DEFAULT_SESSIONS) {
  return trades.filter((t) => {
    if (f.symbols?.length && !f.symbols.includes(t.symbol)) return false;
    if (f.direction && f.direction !== 'All' && t.direction !== f.direction) return false;
    if (f.result === 'Wins' && !(t.net > 0)) return false;
    if (f.result === 'Losses' && !(t.net < 0)) return false;
    if (f.setups?.length && !f.setups.includes(t.setup || 'Untagged')) return false;
    if (f.tags?.length && !f.tags.some((x) => (t.tags || []).includes(x))) return false;
    if (f.sessions?.length && !f.sessions.includes(sessionOf(t.openTime, sessions))) return false;
    if (f.reviewed === 'Reviewed' && !(t.notes || t.setup || (t.rating || 0) > 0)) return false;
    if (f.reviewed === 'Unreviewed' && (t.notes || t.setup || (t.rating || 0) > 0)) return false;
    return true;
  });
}
export const activeFilterCount = (f = {}) =>
  (f.symbols?.length ? 1 : 0) + (f.direction && f.direction !== 'All' ? 1 : 0) + (f.result && f.result !== 'All' ? 1 : 0) +
  (f.setups?.length ? 1 : 0) + (f.tags?.length ? 1 : 0) + (f.sessions?.length ? 1 : 0) + (f.reviewed && f.reviewed !== 'All' ? 1 : 0);

/* ------------------------------ daily map ------------------------------ */
export function dailyMap(trades) {
  const m = new Map();
  for (const t of trades) {
    const k = dayKey(t.closeTime);
    const d = m.get(k) || { key: k, pnl: 0, trades: 0, wins: 0, losses: 0, fees: 0, items: [] };
    d.pnl += t.net;
    d.trades += 1;
    if (t.net > 0) d.wins++; else if (t.net < 0) d.losses++;
    d.fees += (t.commission || 0) + (t.swap || 0) + (t.fee || 0);
    d.items.push(t);
    m.set(k, d);
  }
  m.forEach((d) => (d.pnl = Math.round(d.pnl * 100) / 100));
  return m;
}

/* ------------------------------ core statistics ------------------------------ */
export function computeStats(input, capital0 = 0) {
  const trades = [...input].sort((a, b) => new Date(a.closeTime) - new Date(b.closeTime));
  const n = trades.length;
  const nets = trades.map((t) => t.net);
  const wins = trades.filter((t) => t.net > 0);
  const losses = trades.filter((t) => t.net < 0);
  const grossProfit = sum(wins.map((t) => t.net));
  const grossLoss = Math.abs(sum(losses.map((t) => t.net)));
  const netPnl = sum(nets);

  // equity curve & drawdown (per closed trade)
  let eq = capital0, peak = capital0, maxDDabs = 0, maxDDpct = 0;
  let ddStart = null, longestDD = 0, curDDStart = null;
  const curve = [];
  let cum = 0;
  for (const t of trades) {
    eq += t.net; cum += t.net;
    const ct = new Date(t.closeTime).getTime();
    if (eq > peak) {
      if (curDDStart != null) longestDD = Math.max(longestDD, ct - curDDStart);
      curDDStart = null;
      peak = eq;
    } else if (eq < peak && curDDStart == null) {
      curDDStart = ct;
    }
    const dd = peak - eq;
    const ddPct = peak > 0 ? (dd / peak) * 100 : 0;
    if (dd > maxDDabs) maxDDabs = dd;
    if (ddPct > maxDDpct) maxDDpct = ddPct;
    curve.push({ t: ct, id: t.id, cum: round2(cum), equity: round2(eq), dd: peak > 0 ? -ddPct : 0, ddAbs: -dd, net: t.net });
  }
  if (curDDStart != null && n) longestDD = Math.max(longestDD, Date.now() - curDDStart);

  // streaks
  let bestStreak = 0, worstStreak = 0, run = 0, runL = 0, curStreak = 0;
  for (const t of trades) {
    if (t.net > 0) { run++; runL = 0; bestStreak = Math.max(bestStreak, run); }
    else if (t.net < 0) { runL++; run = 0; worstStreak = Math.max(worstStreak, runL); }
    else { run = 0; runL = 0; }
  }
  curStreak = run > 0 ? run : -runL;

  // daily
  const dm = dailyMap(trades);
  const days = [...dm.values()].sort((a, b) => a.key.localeCompare(b.key));
  let base = capital0;
  const dailyRet = [];
  for (const d of days) {
    dailyRet.push(base > 0 ? d.pnl / base : d.pnl);
    base += d.pnl;
  }
  const mDaily = mean(dailyRet), sDaily = std(dailyRet);
  const downside = Math.sqrt(mean(dailyRet.map((r) => (r < 0 ? r * r : 0))));
  const sharpe = sDaily > 0 ? (mDaily / sDaily) * Math.sqrt(252) : 0;
  const sortino = downside > 0 ? (mDaily / downside) * Math.sqrt(252) : 0;

  // SQN: prefer R-multiples when (almost) all trades have a defined risk
  const rs = trades.filter((t) => t.rMultiple != null).map((t) => t.rMultiple);
  const useR = rs.length >= Math.max(5, n * 0.7);
  const basis = useR ? rs : nets;
  const sqn = std(basis) > 0 ? Math.sqrt(Math.min(basis.length, 100)) * (mean(basis) / std(basis)) : 0;

  const best = days.length ? days.reduce((a, b) => (b.pnl > a.pnl ? b : a)) : null;
  const worst = days.length ? days.reduce((a, b) => (b.pnl < a.pnl ? b : a)) : null;
  const avgWin = wins.length ? grossProfit / wins.length : 0;
  const avgLoss = losses.length ? -grossLoss / losses.length : 0;
  const fees = sum(trades.map((t) => (t.commission || 0) + (t.swap || 0) + (t.fee || 0)));
  const long = trades.filter((t) => t.direction === 'Long');
  const short = trades.filter((t) => t.direction === 'Short');
  const winDays = days.filter((d) => d.pnl > 0).length;

  return {
    n, netPnl: round2(netPnl),
    winners: wins.length, losers: losses.length, breakeven: n - wins.length - losses.length,
    winRate: n ? (wins.length / n) * 100 : 0,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0,
    expectancy: n ? netPnl / n : 0,
    avgWin, avgLoss, payoff: avgLoss ? avgWin / Math.abs(avgLoss) : 0,
    largestWin: wins.length ? Math.max(...wins.map((t) => t.net)) : 0,
    largestLoss: losses.length ? Math.min(...losses.map((t) => t.net)) : 0,
    grossProfit, grossLoss,
    maxDDabs, maxDDpct: -maxDDpct, longestDD,
    recovery: maxDDabs > 0 ? netPnl / maxDDabs : 0,
    sharpe, sortino, sqn, sqnBasis: useR ? 'R' : '$',
    bestStreak, worstStreak, curStreak,
    bestDay: best, worstDay: worst,
    tradingDays: days.length, winDays, dayWinRate: days.length ? (winDays / days.length) * 100 : 0,
    avgDaily: days.length ? netPnl / days.length : 0,
    avgR: rs.length ? mean(rs) : null,
    avgRisk: mean(trades.filter((t) => t.risk > 0).map((t) => t.risk)),
    avgHold: mean(trades.map((t) => t.durationSec || 0)),
    avgHoldWin: mean(wins.map((t) => t.durationSec || 0)),
    avgHoldLoss: mean(losses.map((t) => t.durationSec || 0)),
    fees, volume: sum(trades.map((t) => t.volume || 0)),
    long: { n: long.length, pnl: round2(sum(long.map((t) => t.net))), winRate: long.length ? (long.filter((t) => t.net > 0).length / long.length) * 100 : 0 },
    short: { n: short.length, pnl: round2(sum(short.map((t) => t.net))), winRate: short.length ? (short.filter((t) => t.net > 0).length / short.length) * 100 : 0 },
    curve, days,
  };
}
const round2 = (x) => Math.round(x * 100) / 100;

/* ------------------------------ cumulative series for charts ------------------------------ */
export function cumulativeSeries(trades, capital0 = 0) {
  const sorted = [...trades].sort((a, b) => new Date(a.closeTime) - new Date(b.closeTime));
  if (!sorted.length) return [];
  const first = new Date(sorted[0].openTime).getTime();
  const out = [{ t: first, cum: 0, equity: capital0, dd: 0 }];
  let cum = 0, peak = capital0;
  for (const t of sorted) {
    cum += t.net;
    const eq = capital0 + cum;
    peak = Math.max(peak, eq);
    out.push({ t: new Date(t.closeTime).getTime(), cum: round2(cum), equity: round2(eq), dd: peak > 0 ? -((peak - eq) / peak) * 100 : 0 });
  }
  return out;
}

/* ------------------------------ breakdowns ------------------------------ */
export function groupBy(trades, keyFn, order) {
  const m = new Map();
  for (const t of trades) {
    const keys = [].concat(keyFn(t));
    for (const k of keys) {
      if (k == null || k === '') continue;
      const g = m.get(k) || { key: k, trades: [] };
      g.trades.push(t);
      m.set(k, g);
    }
  }
  let rows = [...m.values()].map((g) => {
    const s = g.trades;
    const w = s.filter((t) => t.net > 0), l = s.filter((t) => t.net < 0);
    const gp = sum(w.map((t) => t.net)), gl = Math.abs(sum(l.map((t) => t.net)));
    const rs = s.filter((t) => t.rMultiple != null).map((t) => t.rMultiple);
    return {
      key: g.key, n: s.length, pnl: round2(sum(s.map((t) => t.net))), wins: w.length, losses: l.length,
      winRate: (w.length / s.length) * 100, pf: gl > 0 ? gp / gl : gp > 0 ? Infinity : 0,
      avg: sum(s.map((t) => t.net)) / s.length, avgR: rs.length ? mean(rs) : null,
      avgHold: mean(s.map((t) => t.durationSec || 0)),
    };
  });
  rows = order ? order.map((k) => rows.find((r) => r.key === k) || { key: k, n: 0, pnl: 0, wins: 0, losses: 0, winRate: 0, pf: 0, avg: 0, avgR: null, avgHold: 0 }) : rows.sort((a, b) => b.pnl - a.pnl);
  return rows;
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const byWeekday = (trades) => groupBy(trades, (t) => WEEKDAYS[(new Date(t.openTime).getDay() + 6) % 7], WEEKDAYS);
export const byHour = (trades) => groupBy(trades, (t) => String(new Date(t.openTime).getHours()).padStart(2, '0'), Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')));
export const bySymbol = (trades) => groupBy(trades, (t) => t.symbol);
export const bySetup = (trades) => groupBy(trades, (t) => t.setup || 'Untagged');
export const byTag = (trades) => groupBy(trades, (t) => t.tags || []);
export const byMistake = (trades) => groupBy(trades, (t) => t.mistakes || []);
export const byEmotion = (trades) => groupBy(trades, (t) => t.emotion);
export const bySession = (trades, sessions = DEFAULT_SESSIONS) => groupBy(trades, (t) => sessionOf(t.openTime, sessions), sessionNames(sessions));
export const byAccount = (trades, accounts) => groupBy(trades, (t) => accounts.find((a) => a.id === t.accountId)?.name || 'Unknown');
export const byMonth = (trades) => groupBy(trades, (t) => dayKey(t.closeTime).slice(0, 7)).sort((a, b) => a.key.localeCompare(b.key));

const HOLD_BUCKETS = [['< 1m', 60], ['1-5m', 300], ['5-15m', 900], ['15-60m', 3600], ['1-4h', 14400], ['4h-1d', 86400], ['> 1d', Infinity]];
export const byDuration = (trades) =>
  groupBy(trades, (t) => HOLD_BUCKETS.find(([, max]) => (t.durationSec || 0) < max)[0], HOLD_BUCKETS.map((b) => b[0]));

export function rDistribution(trades) {
  const rs = trades.filter((t) => t.rMultiple != null);
  const bins = [];
  for (let b = -3; b <= 5; b += 0.5) bins.push({ from: b, label: b <= -3 ? '≤-3R' : b >= 5 ? '≥5R' : `${b}R`, n: 0 });
  rs.forEach((t) => {
    const idx = Math.min(bins.length - 1, Math.max(0, Math.floor((t.rMultiple + 3) / 0.5)));
    bins[idx].n++;
  });
  return bins;
}

/* ------------------------------ calendar ------------------------------ */
export function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - yearStart) / 86400000 + 1) / 7);
}

export function buildMonth(year, month, dm, showWeekends) {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // Monday = 0
  const start = new Date(year, month, 1 - lead);
  const last = new Date(year, month + 1, 0);
  const weeks = [];
  let cur = new Date(start);
  while (cur <= last || weeks.length === 0) {
    const days = [];
    for (let i = 0; i < 7; i++) {
      const key = dayKey(cur);
      const d = dm.get(key);
      days.push({ key, day: cur.getDate(), inMonth: cur.getMonth() === month, pnl: d?.pnl ?? null, trades: d?.trades ?? 0, isWeekend: i >= 5 });
      cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 1);
    }
    const wk = isoWeek(parseDayKey(days[0].key));
    weeks.push({ week: wk, days: showWeekends ? days : days.slice(0, 5), pnl: sum(days.map((d) => d.pnl || 0)), trades: sum(days.map((d) => d.trades)) });
    if (cur > last) break;
  }
  const monthDays = weeks.flatMap((w) => w.days).filter((d) => d.inMonth);
  const maxAbs = Math.max(1, ...monthDays.map((d) => Math.abs(d.pnl || 0)));
  const total = sum(monthDays.map((d) => d.pnl || 0));
  return { weeks, maxAbs, total, tradeCount: sum(monthDays.map((d) => d.trades)) };
}
