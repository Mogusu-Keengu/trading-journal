import React, { useMemo } from 'react';
import { useJournal } from '../context/JournalContext.jsx';
import { byAccount, byDuration, byEmotion, byHour, byMistake, byMonth, bySession, bySetup, bySymbol, byTag, byWeekday, rDistribution } from '../lib/analytics.js';
import { cls, duration, fixed, money, pnlColor } from '../lib/format.js';
import BarPnl from '../components/BarPnl.jsx';
import { Empty } from '../components/ui.jsx';

function Breakdown({ title, rows, symbol, hint, chart = true, wide }) {
  const data = rows.map((r) => ({ name: r.key, v: r.pnl, sub: `${r.n} trades · ${fixed(r.winRate, 0)}% win` }));
  const shown = rows.filter((r) => r.n > 0);
  return (
    <div className={cls('card flex flex-col p-3', wide && 'xl:col-span-2')}>
      <div className="card-title">{title}</div>
      {hint && <div className="mt-0.5 text-[11px] text-zinc-600">{hint}</div>}
      {shown.length === 0 ? (
        <div className="py-10 text-center text-xs text-zinc-600">Not enough data yet</div>
      ) : (
        <>
          {chart && <div className="mt-2 h-[170px]"><BarPnl data={data} symbol={symbol} /></div>}
          <div className="mt-2 max-h-[260px] overflow-auto">
            <table className="w-full text-[12px]">
              <thead className="sticky top-0 bg-panel text-[10px] uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="py-1 text-left font-semibold"> </th>
                  <th className="py-1 text-right font-semibold">Trades</th>
                  <th className="py-1 text-right font-semibold">Win %</th>
                  <th className="py-1 text-right font-semibold">PF</th>
                  <th className="py-1 text-right font-semibold">Avg R</th>
                  <th className="py-1 text-right font-semibold">Avg P&amp;L</th>
                  <th className="py-1 text-right font-semibold">Net</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.key} className="border-t border-line/60">
                    <td className="py-1.5 font-medium text-zinc-200">{r.key}</td>
                    <td className="py-1.5 text-right text-zinc-400">{r.n}</td>
                    <td className="py-1.5 text-right text-zinc-300">{fixed(r.winRate, 0)}%</td>
                    <td className="py-1.5 text-right text-zinc-300">{Number.isFinite(r.pf) ? fixed(r.pf) : '∞'}</td>
                    <td className="py-1.5 text-right text-zinc-400">{r.avgR != null ? fixed(r.avgR) : '—'}</td>
                    <td className={cls('py-1.5 text-right', pnlColor(r.avg))}>{money(r.avg, { symbol, decimals: 0 })}</td>
                    <td className={cls('py-1.5 text-right font-semibold', pnlColor(r.pnl))}>{money(r.pnl, { symbol, decimals: 0 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Row({ label, a, b, fmt = (v) => v }) {
  return (
    <tr className="border-t border-line/60">
      <td className="py-1.5 text-zinc-400">{label}</td>
      <td className="py-1.5 text-right text-zinc-200">{fmt(a)}</td>
      <td className="py-1.5 text-right text-zinc-200">{fmt(b)}</td>
    </tr>
  );
}

export default function Reports() {
  const { trades, accounts, stats: s, symbol, sessions } = useJournal();
  const m = (v) => money(v, { symbol });

  const r = useMemo(() => ({
    symbol: bySymbol(trades), weekday: byWeekday(trades), hour: byHour(trades), session: bySession(trades, sessions), duration: byDuration(trades),
    setup: bySetup(trades), tag: byTag(trades), mistake: byMistake(trades), emotion: byEmotion(trades), account: byAccount(trades, accounts), month: byMonth(trades),
    dist: rDistribution(trades),
  }), [trades, accounts]);

  if (!trades.length) return <div className="card mx-auto mt-8 max-w-xl"><Empty title="No trades to report on">Pick a wider date range or another account, then come back.</Empty></div>;

  const mistakeCost = r.mistake.reduce((a, x) => a + Math.min(0, x.pnl), 0);
  const wins = trades.filter((t) => t.net > 0), losses = trades.filter((t) => t.net < 0);
  const avg = (a, f) => (a.length ? a.reduce((x, t) => x + f(t), 0) / a.length : 0);

  return (
    <div className="mx-auto max-w-[1800px] space-y-3">
      <div className="grid gap-3 xl:grid-cols-3">
        <div className="card p-3">
          <div className="card-title mb-2">Long vs short</div>
          <table className="w-full text-[12px]">
            <thead className="text-[10px] uppercase tracking-wider text-zinc-500"><tr><th /><th className="py-1 text-right font-semibold text-gain">Long</th><th className="py-1 text-right font-semibold text-loss">Short</th></tr></thead>
            <tbody>
              <Row label="Trades" a={s.long.n} b={s.short.n} />
              <Row label="Net P&L" a={s.long.pnl} b={s.short.pnl} fmt={m} />
              <Row label="Win rate" a={s.long.winRate} b={s.short.winRate} fmt={(v) => `${fixed(v, 1)}%`} />
            </tbody>
          </table>
        </div>
        <div className="card p-3">
          <div className="card-title mb-2">Winners vs losers</div>
          <table className="w-full text-[12px]">
            <thead className="text-[10px] uppercase tracking-wider text-zinc-500"><tr><th /><th className="py-1 text-right font-semibold text-gain">Winners</th><th className="py-1 text-right font-semibold text-loss">Losers</th></tr></thead>
            <tbody>
              <Row label="Count" a={wins.length} b={losses.length} />
              <Row label="Average" a={s.avgWin} b={s.avgLoss} fmt={m} />
              <Row label="Largest" a={s.largestWin} b={s.largestLoss} fmt={m} />
              <Row label="Avg hold" a={s.avgHoldWin} b={s.avgHoldLoss} fmt={duration} />
              <Row label="Avg volume" a={avg(wins, (t) => t.volume)} b={avg(losses, (t) => t.volume)} fmt={(v) => fixed(v, 2)} />
            </tbody>
          </table>
        </div>
        <div className="card p-3">
          <div className="card-title mb-2">Risk &amp; consistency</div>
          <table className="w-full text-[12px]">
            <tbody>
              {[
                ['Profit factor', Number.isFinite(s.profitFactor) ? fixed(s.profitFactor) : '∞'],
                ['Sortino ratio', fixed(s.sortino)],
                ['SQN', `${fixed(s.sqn)} (${s.sqnBasis})`],
                ['Max drawdown', `${fixed(s.maxDDpct, 1)}% · ${m(-s.maxDDabs)}`],
                ['Trading days', `${s.tradingDays} · ${fixed(s.dayWinRate, 0)}% green`],
                ['Avg daily P&L', m(s.avgDaily)],
                ['Avg risk per trade', s.avgRisk ? m(s.avgRisk) : '—'],
                ['Total volume', `${fixed(s.volume, 2)} lots`],
              ].map(([k, v]) => (
                <tr key={k} className="border-t border-line/60 first:border-0"><td className="py-1.5 text-zinc-400">{k}</td><td className="py-1.5 text-right text-zinc-200">{v}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Breakdown title="Monthly P&L" rows={r.month} symbol={symbol} />
        <div className="card flex flex-col p-3">
          <div className="card-title">R-multiple distribution</div>
          <div className="mt-0.5 text-[11px] text-zinc-600">Needs a stop loss on the trade — the EA captures it automatically.</div>
          <div className="mt-2 min-h-[220px] flex-1"><BarPnl data={r.dist.map((b) => ({ name: b.label, v: b.n }))} kind="count" color="#a3e635" /></div>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Breakdown title="By symbol" rows={r.symbol} symbol={symbol} />
        <Breakdown title="By weekday (open)" rows={r.weekday} symbol={symbol} />
        <Breakdown title="By session (opened, Kenyan time)" rows={r.session} symbol={symbol} hint={sessions.map((x) => `${x.name} ${x.start}-${x.end}`).join(" · ")} />
        <Breakdown title="By hour of day (local)" rows={r.hour} symbol={symbol} wide />
        <Breakdown title="By holding time" rows={r.duration} symbol={symbol} />
        <Breakdown title="By setup" rows={r.setup} symbol={symbol} />
        <Breakdown title="By tag" rows={r.tag} symbol={symbol} />
        <Breakdown title={`Mistakes · cost ${m(mistakeCost)}`} rows={r.mistake} symbol={symbol} hint="Net P&L of trades you tagged with each mistake." />
        <Breakdown title="By emotion" rows={r.emotion} symbol={symbol} />
        {accounts.length > 1 && <Breakdown title="By account" rows={r.account} symbol={symbol} />}
      </div>
    </div>
  );
}
