import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Search, Star } from 'lucide-react';
import { useJournal } from '../context/JournalContext.jsx';
import { cls, duration, fmtEAT, fixed, money, pnlColor, priceFmt } from '../lib/format.js';
import { Empty, ChipToggle } from '../components/ui.jsx';
import { sessionNames, sessionOf } from '../lib/analytics.js';

const COLS = [
  ['openTime', 'Opened (EAT)', (t) => new Date(t.openTime).getTime()],
  ['session', 'Session', (t) => t.session || ''],
  ['closeTime', 'Closed (EAT)', (t) => new Date(t.closeTime).getTime()],
  ['symbol', 'Symbol', (t) => t.symbol],
  ['direction', 'Side', (t) => t.direction],
  ['volume', 'Lots', (t) => t.volume],
  ['openPrice', 'Entry', (t) => t.openPrice],
  ['closePrice', 'Exit', (t) => t.closePrice],
  ['durationSec', 'Hold', (t) => t.durationSec],
  ['risk', 'Risk', (t) => t.risk || 0],
  ['rMultiple', 'R', (t) => t.rMultiple ?? -999],
  ['fees', 'Fees', (t) => (t.commission || 0) + (t.swap || 0) + (t.fee || 0)],
  ['net', 'Net P&L', (t) => t.net],
];

function toCsv(rows, accounts) {
  const head = ['Account', 'Ticket', 'Symbol', 'Direction', 'Volume', 'Open time', 'Close time', 'Open price', 'Close price', 'SL', 'TP', 'Profit', 'Commission', 'Swap', 'Net', 'Risk', 'R', 'MAE', 'MFE', 'Setup', 'Tags', 'Mistakes', 'Emotion', 'Rating', 'Notes'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = rows.map((t) => [accounts.find((a) => a.id === t.accountId)?.name, t.ticket, t.symbol, t.direction, t.volume, t.openTime, t.closeTime, t.openPrice, t.closePrice, t.sl, t.tp, t.profit, t.commission, t.swap, t.net, t.risk, t.rMultiple, t.mae, t.mfe, t.setup, (t.tags || []).join('|'), (t.mistakes || []).join('|'), t.emotion, t.rating, t.notes].map(esc).join(','));
  return [head.join(','), ...lines].join('\n');
}

export default function Trades() {
  const { trades, accounts, setTradeId, symbol, isAll, sessions, filters, setFilters } = useJournal();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState({ key: 'openTime', dir: -1 });
  const [page, setPage] = useState(0);
  const PER = 50;

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const base = trades.map((t) => ({ ...t, session: sessionOf(t.openTime, sessions) }));
    const f = s ? base.filter((t) => [t.symbol, t.session, t.setup, t.notes, t.comment, String(t.ticket), ...(t.tags || []), ...(t.mistakes || [])].join(' ').toLowerCase().includes(s)) : base;
    const col = COLS.find((c) => c[0] === sort.key)[2];
    return [...f].sort((a, b) => {
      const x = col(a), y = col(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [trades, q, sort, sessions]);

  const pages = Math.max(1, Math.ceil(rows.length / PER));
  const cur = Math.min(page, pages - 1);
  const view = rows.slice(cur * PER, cur * PER + PER);
  const total = rows.reduce((a, t) => a + t.net, 0);

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([toCsv(rows, accounts)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url; a.download = `trades-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1800px] space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-72">
          <Search size={14} className="absolute left-2.5 top-2.5 text-zinc-500" />
          <input className="input !pl-8" placeholder="Search symbol, setup, notes, ticket…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] uppercase tracking-wide text-zinc-500">Session</span>
          <ChipToggle options={sessionNames(sessions)} value={filters.sessions || []} onChange={(v) => { setFilters({ ...filters, sessions: v }); setPage(0); }} />
        </div>
        <div className="text-xs text-zinc-500">{rows.length} trades · net <b className={pnlColor(total)}>{money(total, { sign: true, symbol })}</b></div>
        <button className="btn ml-auto" onClick={exportCsv} disabled={!rows.length}><Download size={13} /> Export CSV</button>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[1200px] text-[13px]">
          <thead className="border-b border-line">
            <tr>
              {!isAll || accounts.length > 1 ? <th className="th">Account</th> : null}
              {COLS.map(([k, label]) => (
                <th key={k} className={cls('th cursor-pointer select-none hover:text-zinc-300', ['net', 'rMultiple', 'fees', 'risk'].includes(k) && 'text-right')}
                  onClick={() => setSort((s) => (s.key === k ? { key: k, dir: -s.dir } : { key: k, dir: -1 }))}>
                  <span className="inline-flex items-center gap-1">{label}{sort.key === k && (sort.dir > 0 ? <ArrowUp size={10} /> : <ArrowDown size={10} />)}</span>
                </th>
              ))}
              <th className="th">Setup</th>
              <th className="th">Review</th>
            </tr>
          </thead>
          <tbody>
            {view.map((t) => {
              const a = accounts.find((x) => x.id === t.accountId);
              return (
                <tr key={t.id} onClick={() => setTradeId(t.id)} className="cursor-pointer border-b border-line/60 hover:bg-zinc-800/50">
                  {!isAll || accounts.length > 1 ? (
                    <td className="px-3 py-2"><span className="inline-flex items-center gap-1.5 text-zinc-400"><span className="h-2 w-2 rounded-full" style={{ background: a?.color }} />{a?.name?.split(' ')[0]}</span></td>
                  ) : null}
                  <td className="px-3 py-2 text-zinc-300">{fmtEAT(t.openTime)}</td>
                  <td className="px-3 py-2"><span className="chip">{t.session}</span></td>
                  <td className="px-3 py-2 text-zinc-400">{fmtEAT(t.closeTime)}</td>
                  <td className="px-3 py-2 font-semibold text-zinc-100">{t.symbol}</td>
                  <td className={cls('px-3 py-2', t.direction === 'Long' ? 'text-gain' : 'text-loss')}>{t.direction}</td>
                  <td className="px-3 py-2 text-zinc-300">{t.volume}</td>
                  <td className="px-3 py-2 text-zinc-400">{priceFmt(t.openPrice)}</td>
                  <td className="px-3 py-2 text-zinc-400">{priceFmt(t.closePrice)}</td>
                  <td className="px-3 py-2 text-zinc-400">{duration(t.durationSec)}</td>
                  <td className="px-3 py-2 text-right text-zinc-400">{t.risk ? money(t.risk, { symbol, decimals: 0 }) : '—'}</td>
                  <td className={cls('px-3 py-2 text-right', t.rMultiple != null ? pnlColor(t.rMultiple) : 'text-zinc-600')}>{t.rMultiple != null ? `${fixed(t.rMultiple)}R` : '—'}</td>
                  <td className="px-3 py-2 text-right text-zinc-500">{money((t.commission || 0) + (t.swap || 0) + (t.fee || 0), { symbol })}</td>
                  <td className={cls('px-3 py-2 text-right font-semibold', pnlColor(t.net))}>{money(t.net, { symbol })}</td>
                  <td className="px-3 py-2">{t.setup ? <span className="chip">{t.setup}</span> : <span className="text-zinc-700">—</span>}</td>
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-1.5 text-zinc-500">
                      {t.rating > 0 && <span className="flex items-center gap-0.5 text-amber-300"><Star size={11} className="fill-amber-300" />{t.rating}</span>}
                      {t.notes && <span title="Has notes">📝</span>}
                      {(t.attachments || []).length > 0 && <span title="Screenshots">🖼</span>}
                      {(t.mistakes || []).length > 0 && <span className="text-loss" title={t.mistakes.join(', ')}>⚠</span>}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <Empty title="No trades match">Adjust the date range, account selection or filters — or connect an MT5 account on the Accounts page.</Empty>}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-xs text-zinc-400">
          <button className="btn" disabled={cur === 0} onClick={() => setPage(cur - 1)}>Previous</button>
          Page {cur + 1} of {pages}
          <button className="btn" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
