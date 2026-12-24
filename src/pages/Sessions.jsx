import React, { useEffect, useMemo, useState } from 'react';
import { Check, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useJournal } from '../context/JournalContext.jsx';
import { DEFAULT_SESSIONS, OFF_HOURS, bySession } from '../lib/analytics.js';
import { cls, money, pnlColor } from '../lib/format.js';

const PALETTE = ['#38bdf8', '#a3e635', '#f59e0b', '#f472b6', '#a78bfa', '#34d399', '#fb7185', '#facc15'];
const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// segments of one session on the 0-1440 minute line (a session that wraps past midnight becomes two)
function segments(s) {
  const a = toMin(s.start), b = toMin(s.end);
  if (a === b) return [[0, 1440]];
  return a < b ? [[a, b]] : [[a, 1440], [0, b]];
}

export default function Sessions() {
  const { sessions, saveSettings, trades, symbol } = useJournal();
  const [draft, setDraft] = useState(sessions);
  const [saved, setSaved] = useState(false);
  useEffect(() => setDraft(sessions), [sessions]);

  const dirty = !same(draft, sessions);
  const set = (i, patch) => { setSaved(false); setDraft((d) => d.map((s, k) => (k === i ? { ...s, ...patch } : s))); };
  const add = () => { setSaved(false); setDraft((d) => [...d, { name: `Session ${d.length + 1}`, start: '08:00', end: '12:00', color: PALETTE[d.length % PALETTE.length] }]); };
  const remove = (i) => { setSaved(false); setDraft((d) => d.filter((_, k) => k !== i)); };

  const problems = useMemo(() => {
    const out = [];
    const names = draft.map((s) => s.name.trim().toLowerCase());
    if (draft.some((s) => !s.name.trim())) out.push('Every session needs a name.');
    if (new Set(names).size !== names.length) out.push('Session names must be different.');
    if (names.includes(OFF_HOURS.toLowerCase())) out.push(`"${OFF_HOURS}" is reserved. It is used automatically for any time not covered by a session.`);
    return out;
  }, [draft]);

  // overlaps: the first session in the list wins
  const overlaps = useMemo(() => {
    const out = [];
    for (let i = 0; i < draft.length; i++) for (let j = i + 1; j < draft.length; j++) {
      const hit = segments(draft[i]).some(([a, b]) => segments(draft[j]).some(([c, d]) => a < d && c < b));
      if (hit) out.push(`${draft[i].name} and ${draft[j].name} overlap. Trades in the overlap go to ${draft[i].name} (the one higher in the list).`);
    }
    return out;
  }, [draft]);

  const stats = useMemo(() => bySession(trades, draft), [trades, draft]);

  const save = async () => {
    await saveSettings({ sessions: draft.map((s) => ({ ...s, name: s.name.trim() })) });
    setSaved(true);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-zinc-100">Sessions</h1>
        <p className="mt-0.5 text-xs text-zinc-500">
          Times are in <b className="text-zinc-300">Kenyan time (EAT, UTC+3)</b>. A trade belongs to the session it was <b className="text-zinc-300">opened</b> in, not the one it closed in.
          Use the session chips on the Trades page, in the Filters menu and in Reports.
        </p>
      </div>

      {/* 24h timeline */}
      <div className="card p-4">
        <div className="mb-2 text-[11px] uppercase tracking-wide text-zinc-500">Your day (Kenyan time)</div>
        <div className="relative h-7 overflow-hidden rounded-md border border-line bg-panel2">
          {draft.map((s, i) => segments(s).map(([a, b], k) => (
            <div key={`${i}-${k}`} className="absolute top-0 h-full opacity-80" title={`${s.name} ${s.start}-${s.end}`}
              style={{ left: `${(a / 1440) * 100}%`, width: `${((b - a) / 1440) * 100}%`, background: s.color }} />
          )))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-zinc-600">
          {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => <span key={h}>{String(h % 24).padStart(2, '0')}:00</span>)}
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-zinc-400">
          {draft.map((s, i) => <span key={i} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.name}</span>)}
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-zinc-600" />{OFF_HOURS} (anything not covered)</span>
        </div>
      </div>

      {/* editor */}
      <div className="card p-4">
        <div className="space-y-2">
          {draft.map((s, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <input type="color" value={s.color} onChange={(e) => set(i, { color: e.target.value })} className="h-9 w-9 cursor-pointer rounded border border-line bg-transparent p-0.5" title="Colour" />
              <input className="input w-44" value={s.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="Session name" maxLength={24} />
              <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">Opens
                <input type="time" className="input w-36" value={s.start} onChange={(e) => set(i, { start: e.target.value || '00:00' })} />
              </label>
              <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">Closes
                <input type="time" className="input w-36" value={s.end} onChange={(e) => set(i, { end: e.target.value || '00:00' })} />
              </label>
              <button className="btn !px-2 text-zinc-500 hover:text-loss" onClick={() => remove(i)} title="Remove"><Trash2 size={14} /></button>
            </div>
          ))}
          {draft.length === 0 && <div className="text-xs text-zinc-500">No sessions. Every trade will show as {OFF_HOURS}.</div>}
        </div>

        {[...problems, ...overlaps].map((m, i) => (
          <div key={i} className={cls('mt-3 text-xs', i < problems.length ? 'text-loss' : 'text-amber-300')}>{m}</div>
        ))}
        <div className="mt-2 text-[11px] text-zinc-600">Tip: a session that runs past midnight (e.g. 22:00 to 02:00) works. A session with the same open and close time covers the whole day.</div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button className="btn" onClick={add} disabled={draft.length >= 8}><Plus size={13} /> Add session</button>
          <button className="btn" onClick={() => { setSaved(false); setDraft(DEFAULT_SESSIONS); }}><RotateCcw size={13} /> Reset to Asia / London / New York</button>
          <button className="btn ml-auto !border-accent/60 !bg-accent/15 text-accent disabled:opacity-40" onClick={save} disabled={!dirty || problems.length > 0}>
            {saved && !dirty ? <><Check size={13} /> Saved</> : 'Save sessions'}
          </button>
        </div>
      </div>

      {/* results per session, using the unsaved draft so you can see the effect */}
      <div className="card overflow-x-auto p-4">
        <div className="mb-2 text-[11px] uppercase tracking-wide text-zinc-500">Results by session (trades in your current date range and filters)</div>
        <table className="w-full min-w-[480px] text-[13px]">
          <thead className="text-left text-[11px] uppercase tracking-wide text-zinc-500">
            <tr><th className="py-1.5">Session</th><th>Trades</th><th>Win rate</th><th className="text-right">Net P&L</th></tr>
          </thead>
          <tbody>
            {stats.map((r) => (
              <tr key={r.key} className="border-t border-line/60">
                <td className="py-1.5 font-medium text-zinc-200">{r.key}</td>
                <td className="text-zinc-400">{r.n}</td>
                <td className="text-zinc-400">{r.n ? `${Math.round(r.winRate)}%` : '—'}</td>
                <td className={cls('text-right font-semibold', pnlColor(r.pnl))}>{money(r.pnl, { symbol })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
