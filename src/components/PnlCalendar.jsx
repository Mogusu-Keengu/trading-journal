import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { buildMonth, dailyMap } from '../lib/analytics.js';
import { cls, dayKey, money, moneyCompact } from '../lib/format.js';

const HEAD = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

function cellStyle(pnl, maxAbs) {
  if (pnl == null || pnl === 0) return {};
  const a = 0.14 + 0.42 * Math.min(1, Math.abs(pnl) / maxAbs);
  const rgb = pnl > 0 ? '34,197,94' : '239,68,68';
  return { background: `rgba(${rgb},${a})`, borderColor: `rgba(${rgb},${Math.min(0.9, a + 0.25)})` };
}

export default function PnlCalendar({ trades, symbol }) {
  const nav = useNavigate();
  const today = new Date();
  const [cursor, setCursor] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [weekends, setWeekends] = useState(null); // null = auto
  const dm = useMemo(() => dailyMap(trades), [trades]);

  const monthPrefix = `${cursor.y}-${String(cursor.m + 1).padStart(2, '0')}`;
  const hasWeekend = useMemo(
    () => [...dm.values()].some((d) => d.key.startsWith(monthPrefix) && [0, 6].includes(new Date(d.key + 'T12:00:00').getDay())),
    [dm, monthPrefix]
  );
  const showWk = weekends ?? hasWeekend;
  const cal = useMemo(() => buildMonth(cursor.y, cursor.m, dm, showWk), [cursor, dm, showWk]);
  const todayKey = dayKey(today);
  const cols = showWk ? 7 : 5;
  const shift = (d) => setCursor(({ y, m }) => { const n = new Date(y, m + d, 1); return { y: n.getFullYear(), m: n.getMonth() }; });
  const monthName = new Date(cursor.y, cursor.m, 1).toLocaleString('en-US', { month: 'short' }).toUpperCase();
  const q = Math.floor(cursor.m / 3) + 1;
  const grid = { gridTemplateColumns: `repeat(${cols}, minmax(0,1fr)) minmax(0,1.05fr)` };

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-center justify-between">
        <button className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white" onClick={() => shift(-1)}><ChevronLeft size={16} /></button>
        <div className="text-center">
          <div className="text-sm font-bold tracking-wide text-zinc-100">{monthName} · Q{q} {cursor.y}</div>
          <div className={cls('text-[11px]', cal.total >= 0 ? 'text-gain' : 'text-loss')}>
            {money(cal.total, { symbol, sign: true })} <span className="text-zinc-500">· {cal.tradeCount} trades</span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button className="rounded border border-line px-1.5 py-0.5 text-[10px] text-zinc-400 hover:text-white" onClick={() => setCursor({ y: today.getFullYear(), m: today.getMonth() })}>Today</button>
          <button className={cls('rounded border px-1.5 py-0.5 text-[10px]', showWk ? 'border-accent/60 text-accent' : 'border-line text-zinc-400 hover:text-white')} onClick={() => setWeekends(!showWk)} title="Show weekends">Wknd</button>
          <button className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white" onClick={() => shift(1)}><ChevronRight size={16} /></button>
        </div>
      </div>

      <div className="grid gap-1.5" style={grid}>
        {HEAD.slice(0, cols).map((h) => (
          <div key={h} className="py-1 text-center text-[10px] font-bold tracking-widest text-zinc-400">{h}</div>
        ))}
        <div className="rounded-sm bg-accent py-1 text-center text-[10px] font-bold tracking-widest text-black">P&amp;L</div>
      </div>

      <div className="mt-1.5 grid flex-1 gap-1.5" style={{ gridTemplateRows: `repeat(${cal.weeks.length}, minmax(58px, 1fr))` }}>
        {cal.weeks.map((w, wi) => (
          <div key={wi} className="grid gap-1.5" style={grid}>
            {w.days.map((d) => {
              const isToday = d.key === todayKey;
              const has = d.trades > 0;
              return (
                <button
                  key={d.key}
                  onClick={() => nav(`/journal?date=${d.key}`)}
                  style={has && d.inMonth ? cellStyle(d.pnl, cal.maxAbs) : undefined}
                  className={cls(
                    'relative flex flex-col items-center justify-center rounded-md border pt-3 text-center transition hover:brightness-125',
                    has && d.inMonth ? '' : 'border-line bg-panel',
                    isToday ? '!border-accent ring-1 ring-accent/60' : '',
                    !d.inMonth && 'opacity-40'
                  )}
                >
                  <span className={cls('absolute left-1.5 top-1 text-[9px] font-bold', has && d.inMonth ? 'text-zinc-200' : 'text-zinc-400')}>{d.day}</span>
                  {has && d.inMonth && (
                    <>
                      <span className={cls('text-[15px] font-bold leading-tight', d.pnl >= 0 ? 'text-gain' : 'text-loss')}>{moneyCompact(d.pnl, symbol)}</span>
                      <span className="text-[9px] text-zinc-400">{d.trades} trade{d.trades > 1 ? 's' : ''}</span>
                    </>
                  )}
                </button>
              );
            })}
            <div
              style={w.trades ? cellStyle(w.pnl, Math.max(cal.maxAbs * 2, 1)) : undefined}
              className={cls('relative flex flex-col items-center justify-center rounded-md border pt-3', w.trades ? '' : 'border-line bg-panel')}
            >
              <span className="absolute left-1.5 top-1 text-[9px] font-bold text-zinc-300">W{w.week}</span>
              {w.trades > 0 && (
                <>
                  <span className={cls('text-[15px] font-bold leading-tight', w.pnl >= 0 ? 'text-gain' : 'text-loss')}>{moneyCompact(w.pnl, symbol)}</span>
                  <span className="text-[9px] text-zinc-400">{w.trades} trade{w.trades > 1 ? 's' : ''}</span>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
