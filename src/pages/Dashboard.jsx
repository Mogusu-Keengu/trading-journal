import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Database, Plus } from 'lucide-react';
import { useJournal } from '../context/JournalContext.jsx';
import { api } from '../lib/api.js';
import { applyFilters, byWeekday, bySymbol, cumulativeSeries } from '../lib/analytics.js';
import { cls, duration, fixed, fmtDate, fmtDateTime, money, pct, pnlColor, parseDayKey } from '../lib/format.js';
import StatCard from '../components/StatCard.jsx';
import PnlChart from '../components/PnlChart.jsx';
import PnlCalendar from '../components/PnlCalendar.jsx';
import BarPnl from '../components/BarPnl.jsx';
import { Empty, Segmented } from '../components/ui.jsx';

const tone = (v) => (v > 0 ? 'gain' : v < 0 ? 'loss' : 'neutral');

// delta vs 30 days ago; `better` = does a higher number mean better?
function delta(cur, prev, fmt, better = true) {
  if (prev == null) return null;
  const d = cur - prev;
  if (!Number.isFinite(d) || Math.abs(d) < 1e-9) return null;
  return { up: d > 0, good: better ? d > 0 : d < 0, text: (d > 0 ? '+' : '') + fmt(d) };
}

function Panel({ title, right, children, className, bodyClass = 'h-[260px]', fill }) {
  return (
    <div className={cls('card flex flex-col p-3', className)}>
      <div className="mb-2 flex items-center justify-between">
        <div className="card-title">{title}</div>
        {right}
      </div>
      <div className={cls('min-h-0', fill && 'flex-1', bodyClass)}>{children}</div>
    </div>
  );
}

function Welcome() {
  const [busy, setBusy] = useState(false);
  const { refresh } = useJournal();
  return (
    <div className="card mx-auto mt-10 max-w-xl">
      <Empty title="Welcome to your trade journal" icon={<Database className="text-accent" size={32} />}>
        Add your MT5 accounts, attach the sync Expert Advisor to each terminal and your trades will appear here automatically.
        Want to look around first? Load some demo data — you can remove it with one click later.
        <div className="mt-4 flex justify-center gap-2">
          <Link to="/accounts" className="btn btn-primary"><Plus size={13} /> Add MT5 account</Link>
          <button className="btn" disabled={busy} onClick={async () => { setBusy(true); await api.loadDemo(); await refresh(); setBusy(false); }}>Load demo data</button>
        </div>
      </Empty>
    </div>
  );
}

export default function Dashboard() {
  const { accounts, trades, scopedTrades, scopedOpen, stats: s, prevStats: p, capital0, filters, symbol, setTradeId, range, sessions } = useJournal();
  const [mode, setMode] = useState('P&L');
  const m = (v) => money(v, { symbol });

  const calTrades = useMemo(() => applyFilters(scopedTrades, filters, sessions), [scopedTrades, filters, sessions]);
  const series = useMemo(() => cumulativeSeries(trades, capital0), [trades, capital0]);
  const main = useMemo(() => {
    const key = mode === 'P&L' ? 'cum' : mode === 'Equity' ? 'equity' : 'dd';
    return series.map((d) => ({ t: d.t, v: d[key] }));
  }, [series, mode]);
  const longSeries = useMemo(() => cumulativeSeries(trades.filter((t) => t.direction === 'Long'), 0).map((d) => ({ t: d.t, v: d.cum })), [trades]);
  const shortSeries = useMemo(() => cumulativeSeries(trades.filter((t) => t.direction === 'Short'), 0).map((d) => ({ t: d.t, v: d.cum })), [trades]);
  const recent = useMemo(() => [...trades].sort((a, b) => new Date(b.closeTime) - new Date(a.closeTime)).slice(0, 40), [trades]);
  const daily = useMemo(() => s.days.slice(-30).map((d) => ({ name: fmtDate(parseDayKey(d.key)).slice(0, 5), v: d.pnl, sub: `${d.trades} trades` })), [s.days]);
  const wk = useMemo(() => byWeekday(trades).filter((r) => r.n || true).slice(0, 7).map((r) => ({ name: r.key, v: r.pnl, sub: `${r.n} trades · ${fixed(r.winRate, 0)}% win` })), [trades]);
  const sym = useMemo(() => bySymbol(trades).slice(0, 8).map((r) => ({ name: r.key, v: r.pnl, sub: `${r.n} trades · ${fixed(r.winRate, 0)}% win` })), [trades]);

  if (accounts.length === 0) return <Welcome />;

  const spans = range !== 'Today' && range !== 'Yesterday' && range !== 'This Week';
  const P = spans ? p : null;
  const pf = s.profitFactor;

  return (
    <div className="mx-auto max-w-[1800px] space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Net P&L" value={m(s.netPnl)} tone={tone(s.netPnl)} delta={P && delta(s.netPnl, P.netPnl, (v) => m(Math.abs(v)).replace(/^/, '').replace('-', ''))} />
        <StatCard label="Total trades" value={String(s.n)} delta={P && delta(s.n, P.n, (v) => String(v))} />
        <StatCard label="Win rate" value={pct(s.winRate)} delta={P && delta(s.winRate, P.winRate, (v) => pct(v, 1))} />
        <StatCard label="Max drawdown" value={pct(s.maxDDpct)} tone={s.maxDDpct < 0 ? 'neutral' : 'neutral'} info="Largest peak-to-trough fall of the equity curve, in % of peak equity." delta={P && delta(s.maxDDpct, P.maxDDpct, (v) => pct(v, 1))} />
        <StatCard label="Profit factor" value={Number.isFinite(pf) ? fixed(pf) : '∞'} delta={P && delta(pf, P.profitFactor, (v) => fixed(v))} info="Gross profit ÷ gross loss." />
        <StatCard label="Sharpe ratio" value={fixed(s.sharpe)} info="Annualised (√252) from daily returns on account capital, trading days only." delta={P && delta(s.sharpe, P.sharpe, (v) => fixed(v))} />
        <StatCard label="Expectancy" value={m(s.expectancy)} tone={tone(s.expectancy)} info="Average net P&L per trade." delta={P && delta(s.expectancy, P.expectancy, (v) => m(Math.abs(v)))} />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Best day" value={s.bestDay ? m(s.bestDay.pnl) : '—'} tone={s.bestDay ? tone(s.bestDay.pnl) : undefined} compact />
        <StatCard label="Winning trades" value={String(s.winners)} compact delta={P && delta(s.winners, P.winners, String)} />
        <StatCard label="Losing trades" value={String(s.losers)} compact delta={P && delta(s.losers, P.losers, String, false)} />
        <StatCard label="Best streak" value={String(s.bestStreak)} compact />
        <StatCard label="Worst streak" value={String(s.worstStreak)} compact />
        <StatCard label="Longest drawdown" value={s.longestDD ? duration(s.longestDD / 1000) : '—'} compact />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <StatCard label="Avg win" value={m(s.avgWin)} tone="gain" compact />
        <StatCard label="Avg loss" value={m(s.avgLoss)} tone="loss" compact />
        <StatCard label="Payoff ratio" value={fixed(s.payoff)} compact info="Average win ÷ average loss." />
        <StatCard label="Avg R" value={s.avgR != null ? `${fixed(s.avgR)}R` : '—'} compact info="Average R-multiple (needs a stop loss on the trades)." />
        <StatCard label="SQN" value={fixed(s.sqn)} compact info={`System Quality Number on ${s.sqnBasis === 'R' ? 'R-multiples' : 'trade P&L'}. >2 good, >3 excellent.`} />
        <StatCard label="Recovery factor" value={fixed(s.recovery)} compact info="Net profit ÷ max drawdown (in money)." />
        <StatCard label="Fees & swap" value={m(s.fees)} compact tone={s.fees < 0 ? 'loss' : 'neutral'} />
        <StatCard label="Avg hold" value={s.n ? duration(s.avgHold) : '—'} compact />
      </div>

      {scopedOpen.length > 0 && (
        <div className="card p-3">
          <div className="card-title mb-2">Open positions · floating {m(scopedOpen.reduce((a, o) => a + o.profit, 0))}</div>
          <div className="flex flex-wrap gap-2">
            {scopedOpen.map((o) => (
              <div key={o.id} className="flex items-center gap-3 rounded-md border border-line bg-panel2 px-3 py-1.5 text-xs">
                <span className="font-semibold text-zinc-100">{o.symbol}</span>
                <span className={o.direction === 'Long' ? 'text-gain' : 'text-loss'}>{o.direction}</span>
                <span className="text-zinc-500">{o.volume} lots</span>
                <span className={cls('font-semibold', pnlColor(o.profit))}>{money(o.profit, { sign: true, symbol })}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title={mode === 'P&L' ? 'Cumulative P&L' : mode === 'Equity' ? 'Equity curve' : 'Drawdown'} bodyClass="min-h-[380px]" fill
          right={<Segmented options={['P&L', 'Equity', 'Drawdown']} value={mode} onChange={setMode} />}>
          <PnlChart data={main} baseline={mode === 'Equity' ? capital0 : 0} kind={mode === 'Drawdown' ? 'pct' : 'money'} symbol={symbol} />
        </Panel>
        <div className="card p-3"><PnlCalendar trades={calTrades} symbol={symbol} /></div>
      </div>

      <div className="grid gap-3 xl:grid-cols-[1fr_1.15fr_1fr]">
        <Panel title={`Long P&L · ${m(s.long.pnl)} · ${s.long.n} trades · ${fixed(s.long.winRate, 0)}% win`} bodyClass="h-[300px]">
          <PnlChart data={longSeries} symbol={symbol} />
        </Panel>
        <div className="card flex flex-col p-3">
          <div className="card-title mb-2">Recent trades</div>
          <div className="h-[300px] overflow-auto">
            <table className="w-full text-[13px]">
              <thead className="sticky top-0 bg-panel">
                <tr className="text-[11px] uppercase tracking-wider text-zinc-500">
                  <th className="px-2 py-1.5 text-left font-semibold">Date</th>
                  <th className="px-2 py-1.5 text-left font-semibold">Ticker</th>
                  <th className="px-2 py-1.5 text-left font-semibold">Direction</th>
                  <th className="px-2 py-1.5 text-right font-semibold">P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {recent.length === 0 && <tr><td colSpan={4} className="py-10 text-center text-xs text-zinc-600">No trades in this period</td></tr>}
                {recent.map((t) => (
                  <tr key={t.id} onClick={() => setTradeId(t.id)} className="cursor-pointer border-t border-line/70 hover:bg-zinc-800/50">
                    <td className="px-2 py-2 text-zinc-300">{fmtDate(t.closeTime)}</td>
                    <td className="px-2 py-2 font-semibold text-zinc-100">{t.symbol}</td>
                    <td className="px-2 py-2 text-zinc-300">{t.direction}</td>
                    <td className={cls('px-2 py-2 text-right font-semibold', pnlColor(t.net))}>{money(t.net, { symbol })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <Panel title={`Short P&L · ${m(s.short.pnl)} · ${s.short.n} trades · ${fixed(s.short.winRate, 0)}% win`} bodyClass="h-[300px]">
          <PnlChart data={shortSeries} symbol={symbol} />
        </Panel>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Panel title="Daily P&L · last 30 trading days" bodyClass="h-[220px]"><BarPnl data={daily} symbol={symbol} /></Panel>
        <Panel title="P&L by weekday" bodyClass="h-[220px]"><BarPnl data={wk} symbol={symbol} /></Panel>
        <Panel title="P&L by symbol" bodyClass="h-[220px]"><BarPnl data={sym} symbol={symbol} horizontal /></Panel>
      </div>
    </div>
  );
}
