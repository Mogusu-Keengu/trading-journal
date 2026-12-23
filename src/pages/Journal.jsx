import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useJournal } from '../context/JournalContext.jsx';
import { dailyMap } from '../lib/analytics.js';
import { cls, dayKey, duration, fmtLongDate, money, pnlColor } from '../lib/format.js';
import { Field, Segmented, Stars } from '../components/ui.jsx';

const BIAS = ['Bullish', 'Bearish', 'Neutral'];
const GRADES = ['A', 'B', 'C', 'D', 'F'];

function Area({ label, value, onChange, placeholder, rows = 4 }) {
  return (
    <Field label={label}>
      <textarea className="input resize-y leading-relaxed" rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export default function Journal() {
  const { scopedTrades, journal, saveJournal, setTradeId, symbol, accounts } = useJournal();
  const [params, setParams] = useSearchParams();
  const today = dayKey(new Date());
  const date = params.get('date') || today;
  const dm = useMemo(() => dailyMap(scopedTrades), [scopedTrades]);

  const days = useMemo(() => {
    const keys = new Set([...dm.keys(), ...Object.keys(journal), today]);
    return [...keys].sort().reverse();
  }, [dm, journal, today]);

  const saved = journal[date] || {};
  const [form, setForm] = useState(saved);
  const timer = useRef(null);
  useEffect(() => { setForm(journal[date] || {}); }, [date]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (patch) => {
    const next = { ...form, ...patch };
    setForm(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => saveJournal(date, patch), 600);
    if (Object.keys(patch).some((k) => ['bias', 'mood', 'grade', 'followedPlan'].includes(k))) { clearTimeout(timer.current); saveJournal(date, patch); }
  };
  const flush = () => { clearTimeout(timer.current); saveJournal(date, form); };

  const day = dm.get(date);
  const items = [...(day?.items || [])].sort((a, b) => new Date(a.closeTime) - new Date(b.closeTime));
  const idx = days.indexOf(date);

  return (
    <div className="mx-auto grid max-w-[1500px] gap-3 lg:grid-cols-[280px_1fr]">
      <aside className="card max-h-[calc(100vh-130px)] overflow-auto p-2 lg:sticky lg:top-[110px]">
        <div className="px-2 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Days</div>
        <div className="mb-2 px-2"><input type="date" className="input" value={date} onChange={(e) => e.target.value && setParams({ date: e.target.value })} /></div>
        {days.map((k) => {
          const d = dm.get(k);
          const j = journal[k];
          return (
            <button key={k} onClick={() => setParams({ date: k })}
              className={cls('flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-[13px] hover:bg-zinc-800', k === date && 'bg-zinc-800 ring-1 ring-zinc-700')}>
              <span>
                <span className="block text-zinc-200">{new Date(k + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <span className="text-[11px] text-zinc-500">{d ? `${d.trades} trade${d.trades > 1 ? 's' : ''}` : 'no trades'}{j && (j.plan || j.review) ? ' · journaled' : ''}</span>
              </span>
              {d && <span className={cls('text-xs font-semibold', pnlColor(d.pnl))}>{money(d.pnl, { symbol, decimals: 0 })}</span>}
            </button>
          );
        })}
      </aside>

      <section className="space-y-3">
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <div className="text-lg font-semibold text-zinc-100">{fmtLongDate(date)}</div>
            <div className="mt-0.5 text-xs text-zinc-500">
              {day ? `${day.trades} trades · ${day.wins}W / ${day.losses}L · fees ${money(day.fees, { symbol })}` : 'No trades closed on this day'}
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className={cls('text-2xl font-bold', day ? pnlColor(day.pnl) : 'text-zinc-600')}>{day ? money(day.pnl, { sign: true, symbol }) : '—'}</div>
            <div className="flex gap-1">
              <button className="btn" disabled={idx >= days.length - 1} onClick={() => setParams({ date: days[idx + 1] })}>←</button>
              <button className="btn" disabled={idx <= 0} onClick={() => setParams({ date: days[idx - 1] })}>→</button>
            </div>
          </div>
        </div>

        <div className="grid gap-3 xl:grid-cols-2" onBlur={flush}>
          <div className="card space-y-3 p-4">
            <div className="card-title">Pre-market plan</div>
            <Field label="Market bias"><Segmented options={BIAS} value={form.bias || ''} onChange={(v) => change({ bias: v })} /></Field>
            <Area label="Plan" rows={5} value={form.plan || ''} onChange={(v) => change({ plan: v })} placeholder="Key levels, news, setups you'll take, max trades, max loss for the day…" />
            <Field label="Mood before trading"><Stars value={form.mood || 0} onChange={(v) => change({ mood: v })} size={20} /></Field>
          </div>
          <div className="card space-y-3 p-4">
            <div className="card-title">End-of-day review</div>
            <div className="flex flex-wrap items-end gap-5">
              <Field label="Followed the plan?"><Segmented options={['Yes', 'No']} value={form.followedPlan === true ? 'Yes' : form.followedPlan === false ? 'No' : ''} onChange={(v) => change({ followedPlan: v === 'Yes' })} /></Field>
              <Field label="Day grade"><Segmented options={GRADES} value={form.grade || ''} onChange={(v) => change({ grade: v })} /></Field>
            </div>
            <Area label="What happened" rows={3} value={form.review || ''} onChange={(v) => change({ review: v })} placeholder="How did the session go? What did the market do?" />
            <Area label="Lessons / what to improve" rows={3} value={form.lessons || ''} onChange={(v) => change({ lessons: v })} placeholder="One thing to repeat, one thing to fix." />
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="card-title border-b border-line px-4 py-2.5">Trades closed this day</div>
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-zinc-600">Nothing to review — a no-trade day is also a decision.</div>
          ) : (
            <table className="w-full text-[13px]">
              <tbody>
                {items.map((t) => {
                  const a = accounts.find((x) => x.id === t.accountId);
                  return (
                    <tr key={t.id} onClick={() => setTradeId(t.id)} className="cursor-pointer border-b border-line/60 last:border-0 hover:bg-zinc-800/50">
                      <td className="px-4 py-2.5"><span className="inline-block h-2 w-2 rounded-full" style={{ background: a?.color }} /></td>
                      <td className="py-2.5 font-semibold text-zinc-100">{t.symbol}</td>
                      <td className={cls('py-2.5', t.direction === 'Long' ? 'text-gain' : 'text-loss')}>{t.direction}</td>
                      <td className="py-2.5 text-zinc-400">{new Date(t.closeTime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · {duration(t.durationSec)}</td>
                      <td className="py-2.5 text-zinc-400">{t.setup || <span className="text-zinc-700">no setup</span>}</td>
                      <td className="py-2.5 text-right text-zinc-400">{t.rMultiple != null ? `${t.rMultiple}R` : ''}</td>
                      <td className={cls('px-4 py-2.5 text-right font-semibold', pnlColor(t.net))}>{money(t.net, { symbol })}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
