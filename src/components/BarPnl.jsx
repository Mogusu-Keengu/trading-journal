import React from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { moneyCompact, money } from '../lib/format.js';

const AXIS = { fontSize: 11, fill: '#8a8a8a' };

/** Green/red bar chart. data: [{ name, v, sub? }]. kind: 'money' | 'count' */
export default function BarPnl({ data, symbol = '$', horizontal = false, kind = 'money', color, height = '100%' }) {
  if (!data.length) return <div className="flex h-full items-center justify-center text-xs text-zinc-600">No data</div>;
  const fmt = (v) => (kind === 'money' ? moneyCompact(v, symbol) : String(Math.round(v)));
  const tip = (v) => (kind === 'money' ? money(v, { symbol }) : `${v}`);
  const fill = (v) => color || (v >= 0 ? '#4ade80' : '#f87171');
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 6, right: 8, left: horizontal ? 8 : 0, bottom: 0 }}>
        <CartesianGrid stroke="#262626" horizontal={!horizontal} vertical={horizontal} />
        {horizontal ? (
          <>
            <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} tickFormatter={fmt} />
            <YAxis type="category" dataKey="name" tick={AXIS} axisLine={false} tickLine={false} width={64} />
          </>
        ) : (
          <>
            <XAxis dataKey="name" tick={AXIS} axisLine={false} tickLine={false} interval={data.length <= 14 ? 0 : "preserveStartEnd"} minTickGap={8} />
            <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={fmt} width={48} />
          </>
        )}
        <ReferenceLine {...(horizontal ? { x: 0 } : { y: 0 })} stroke="#555" />
        <Tooltip
          cursor={{ fill: 'rgba(255,255,255,0.04)' }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload;
            return (
              <div className="rounded-md border border-line bg-panel2 px-2.5 py-1.5 text-xs shadow-lg">
                <div className="text-zinc-400">{p.name}</div>
                <div className={`font-semibold ${p.v >= 0 || kind === 'count' ? 'text-gain' : 'text-loss'}`}>{tip(p.v)}</div>
                {p.sub && <div className="text-zinc-500">{p.sub}</div>}
              </div>
            );
          }}
        />
        <Bar dataKey="v" radius={2} isAnimationActive={false} maxBarSize={28}>
          {data.map((d, i) => <Cell key={i} fill={fill(d.v)} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
