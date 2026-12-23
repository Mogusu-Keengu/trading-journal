import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus, X } from 'lucide-react';
import { useJournal } from '../context/JournalContext.jsx';
import { api } from '../lib/api.js';
import { sessionOf } from '../lib/analytics.js';
import { cls, duration, fmtDateTime, fixed, money, pnlColor, priceFmt } from '../lib/format.js';
import { ChipToggle, Field, Stars, TagInput } from './ui.jsx';

const EMOTIONS = ['Confident', 'Calm', 'Anxious', 'FOMO', 'Greedy', 'Fearful', 'Frustrated', 'Bored'];

function Metric({ label, value, tone }) {
  return (
    <div className="rounded-md border border-line bg-panel2 px-2.5 py-2">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">{label}</div>
      <div className={cls('mt-0.5 text-sm font-semibold text-zinc-100', tone)}>{value}</div>
    </div>
  );
}

export default function TradeDrawer() {
  const { tradeId, setTradeId, trades, scopedTrades, accounts, settings, updateTrade, symbol } = useJournal();
  const trade = useMemo(() => scopedTrades.find((t) => t.id === tradeId), [scopedTrades, tradeId]);
  const [notes, setNotes] = useState('');
  const saveTimer = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => { setNotes(trade?.notes || ''); }, [trade?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => [...trades].sort((a, b) => new Date(b.closeTime) - new Date(a.closeTime)), [trades]);
  const idx = list.findIndex((t) => t.id === tradeId);

  useEffect(() => {
    if (!tradeId) return;
    const h = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'Escape') setTradeId(null);
      if (e.key === 'ArrowDown' && idx < list.length - 1) setTradeId(list[idx + 1].id);
      if (e.key === 'ArrowUp' && idx > 0) setTradeId(list[idx - 1].id);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [tradeId, idx, list, setTradeId]);

  if (!trade) return null;
  const acc = accounts.find((a) => a.id === trade.accountId);
  const set = (patch) => updateTrade(trade.id, patch);
  const onNotes = (v) => {
    setNotes(v);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => set({ notes: v }), 700);
  };

  const addImage = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const dataUrl = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(file); });
    try {
      const { url } = await api.upload(dataUrl);
      set({ attachments: [...(trade.attachments || []), url] });
    } catch (e) { alert('Upload failed: ' + e.message); }
  };
  const onPaste = (e) => {
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
    if (item) { e.preventDefault(); addImage(item.getAsFile()); }
  };

  const mfeCapture = trade.mfe > 0 && trade.net > 0 ? (trade.profit / trade.mfe) * 100 : null;
  const maeVsRisk = trade.mae != null && trade.risk > 0 ? (Math.abs(trade.mae) / trade.risk) * 100 : null;

  return (
    <div className="fixed inset-0 z-50" onMouseDown={(e) => e.target === e.currentTarget && setTradeId(null)}>
      <div className="absolute inset-0 bg-black/50" onMouseDown={() => setTradeId(null)} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-[540px] flex-col border-l border-line bg-panel shadow-2xl" onPaste={onPaste} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold text-zinc-100">{trade.symbol}</span>
              <span className={cls('rounded px-1.5 py-0.5 text-[11px] font-semibold', trade.direction === 'Long' ? 'bg-gain/15 text-gain' : 'bg-loss/15 text-loss')}>{trade.direction}</span>
              <span className="chip">{sessionOf(trade.openTime)}</span>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-zinc-500">
              {acc && <span className="inline-block h-2 w-2 rounded-full" style={{ background: acc.color }} />}
              {acc?.name} · #{trade.ticket} · {fmtDateTime(trade.openTime)} → {fmtDateTime(trade.closeTime)}
            </div>
          </div>
          <div className="text-right">
            <div className={cls('text-xl font-bold', pnlColor(trade.net))}>{money(trade.net, { sign: true, symbol })}</div>
            {trade.rMultiple != null && <div className={cls('text-xs font-semibold', pnlColor(trade.rMultiple))}>{trade.rMultiple > 0 ? '+' : ''}{trade.rMultiple}R</div>}
          </div>
          <div className="flex items-center">
            <button className="rounded p-1 text-zinc-400 hover:bg-zinc-800 disabled:opacity-30" disabled={idx <= 0} onClick={() => setTradeId(list[idx - 1].id)} title="Newer (↑)"><ChevronLeft size={16} className="rotate-90" /></button>
            <button className="rounded p-1 text-zinc-400 hover:bg-zinc-800 disabled:opacity-30" disabled={idx < 0 || idx >= list.length - 1} onClick={() => setTradeId(list[idx + 1].id)} title="Older (↓)"><ChevronRight size={16} className="rotate-90" /></button>
            <button className="rounded p-1 text-zinc-400 hover:bg-zinc-800" onClick={() => setTradeId(null)}><X size={18} /></button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-auto px-5 py-4">
          <div className="grid grid-cols-3 gap-2">
            <Metric label="Entry" value={priceFmt(trade.openPrice)} />
            <Metric label="Exit" value={priceFmt(trade.closePrice)} />
            <Metric label="Volume" value={`${trade.volume} lots`} />
            <Metric label="Stop loss" value={priceFmt(trade.sl)} />
            <Metric label="Take profit" value={priceFmt(trade.tp)} />
            <Metric label="Risk" value={trade.risk ? money(trade.risk, { symbol }) : '—'} />
            <Metric label="Gross P&L" value={money(trade.profit, { sign: true, symbol })} tone={pnlColor(trade.profit)} />
            <Metric label="Commission" value={money(trade.commission, { symbol })} />
            <Metric label="Swap + fees" value={money((trade.swap || 0) + (trade.fee || 0), { symbol })} />
            <Metric label="Hold time" value={duration(trade.durationSec)} />
            <Metric label="MAE (worst)" value={trade.mae != null ? money(trade.mae, { symbol }) : '—'} tone="text-loss" />
            <Metric label="MFE (best)" value={trade.mfe != null ? money(trade.mfe, { symbol }) : '—'} tone="text-gain" />
          </div>
          {(mfeCapture != null || maeVsRisk != null) && (
            <div className="grid grid-cols-2 gap-2 text-[11px] text-zinc-400">
              {mfeCapture != null && <div className="rounded-md border border-line px-3 py-2">You captured <b className="text-zinc-100">{fixed(mfeCapture, 0)}%</b> of the best open profit (MFE).</div>}
              {maeVsRisk != null && <div className="rounded-md border border-line px-3 py-2">Worst drawdown was <b className="text-zinc-100">{fixed(maeVsRisk, 0)}%</b> of your planned risk.</div>}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Setup">
              <input list="setups-list" className="input" value={trade.setup || ''} onChange={(e) => set({ setup: e.target.value })} placeholder="e.g. Breakout" />
              <datalist id="setups-list">{(settings.setups || []).map((s) => <option key={s} value={s} />)}</datalist>
            </Field>
            <Field label="Emotion">
              <select className="input" value={trade.emotion || ''} onChange={(e) => set({ emotion: e.target.value })}>
                <option value="">—</option>
                {EMOTIONS.map((e) => <option key={e}>{e}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Execution rating"><Stars value={trade.rating || 0} onChange={(v) => set({ rating: v })} size={20} /></Field>
          <Field label="Tags"><TagInput value={trade.tags || []} onChange={(v) => set({ tags: v })} placeholder="A+ setup, London open…" /></Field>
          <Field label="Mistakes"><ChipToggle options={settings.mistakes || []} value={trade.mistakes || []} onChange={(v) => set({ mistakes: v })} /></Field>

          <Field label="Notes">
            <textarea className="input min-h-[110px] resize-y leading-relaxed" value={notes} onChange={(e) => onNotes(e.target.value)} onBlur={() => notes !== (trade.notes || '') && set({ notes })}
              placeholder="Why did you take it? What did you see? What would you do differently?" />
          </Field>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="label !mb-0">Screenshots</span>
              <button className="btn !py-1" onClick={() => fileRef.current?.click()}><ImagePlus size={13} /> Add</button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { addImage(e.target.files[0]); e.target.value = ''; }} />
            </div>
            {(trade.attachments || []).length === 0 ? (
              <div className="rounded-md border border-dashed border-line px-3 py-5 text-center text-[11px] text-zinc-600">Paste (Ctrl+V) a chart screenshot here, or use Add.</div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {trade.attachments.map((u) => (
                  <div key={u} className="group relative overflow-hidden rounded-md border border-line">
                    <a href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="h-32 w-full object-cover" /></a>
                    <button className="absolute right-1 top-1 hidden rounded bg-black/70 p-1 text-zinc-200 group-hover:block" onClick={() => set({ attachments: trade.attachments.filter((x) => x !== u) })}><X size={12} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
