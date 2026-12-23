import React, { useId, useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtDate, moneyCompact, money, pad } from '../lib/format.js';

const GREEN = '#4ade80';
const RED = '#f87171';
const AXIS = { fontSize: 11, fill: '#8a8a8a' };

const tickDate = (t) => {
  const d = new Date(t);
  return `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })}`;
};

/**
 * Area chart that is green above `baseline` and red below it (matches the inspiration).
 * data: [{ t: epochMs, v: number }]
 */
export default function PnlChart({ data, baseline = 0, kind = 'money', symbol = '$', height = '100%', emptyText = 'No trades in this period' }) {
  const gid = useId().replace(/:/g, '');
  const { off, min, max } = useMemo(() => {
    const vs = data.map((d) => d.v).concat(baseline);
    const mn = Math.min(...vs), mx = Math.max(...vs);
    const o = mx === mn ? 1 : Math.min(1, Math.max(0, (mx - baseline) / (mx - mn)));
    return { off: o, min: mn, max: mx };
  }, [data, baseline]);

  if (!data.length) {
    return <div className="flex h-full items-center justify-center text-xs text-zinc-600">{emptyText}</div>;
  }
  // clean tick values (0 / 500 / 1,000 …) kept inside a lightly padded domain
  const span = max - min || 1;
  const raw = span / 5;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) || raw;
  const lo = min - span * 0.04;
  const hi = max + span * 0.04;
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  const yFmt = (v) => (kind === 'pct' ? `${v.toFixed(1)}%` : moneyCompact(v, symbol));
  const tipFmt = (v) => (kind === 'pct' ? `${v.toFixed(2)}%` : money(v, { symbol }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`s${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset={0} stopColor={GREEN} />
            <stop offset={off} stopColor={GREEN} />
            <stop offset={off} stopColor={RED} />
            <stop offset={1} stopColor={RED} />
          </linearGradient>
          <linearGradient id={`f${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset={0} stopColor={GREEN} stopOpacity={0.32} />
            <stop offset={off} stopColor={GREEN} stopOpacity={0.04} />
            <stop offset={off} stopColor={RED} stopOpacity={0.04} />
            <stop offset={1} stopColor={RED} stopOpacity={0.42} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#262626" strokeDasharray="0" vertical={false} />
        <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={tickDate} tick={AXIS} axisLine={false} tickLine={false} minTickGap={36} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={yFmt} width={52} domain={[lo, hi]} ticks={ticks} />
        <ReferenceLine y={baseline} stroke="#6b6b6b" strokeDasharray="3 3" />
        <Tooltip
          cursor={{ stroke: '#555', strokeDasharray: '3 3' }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload;
            const d = new Date(p.t);
            return (
              <div className="rounded-md border border-line bg-panel2 px-2.5 py-1.5 text-xs shadow-lg">
                <div className="text-zinc-400">{fmtDate(p.t)} {pad(d.getHours())}:{pad(d.getMinutes())}</div>
                <div className={p.v >= baseline ? 'font-semibold text-gain' : 'font-semibold text-loss'}>{tipFmt(p.v)}</div>
              </div>
            );
          }}
        />
        <Area type="monotone" dataKey="v" baseValue={baseline} stroke={`url(#s${gid})`} strokeWidth={2} fill={`url(#f${gid})`} dot={false} isAnimationActive={false} activeDot={{ r: 3.5, fill: '#fff', stroke: '#000' }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
