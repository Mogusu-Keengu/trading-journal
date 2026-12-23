import React from 'react';
import { ArrowDown, ArrowUp, Info } from 'lucide-react';
import { cls } from '../lib/format.js';

// "$1,471.16" -> big "$1,471" + small ".16", like the inspiration screenshot
export function BigNumber({ text, tone = 'neutral', size = 'text-2xl' }) {
  const i = text.lastIndexOf('.');
  const hasDec = i > 0 && /^\.\d+/.test(text.slice(i)) && !text.includes('%');
  const main = hasDec ? text.slice(0, i) : text;
  const dec = hasDec ? text.slice(i) : '';
  const color = tone === 'gain' ? 'text-gain' : tone === 'loss' ? 'text-loss' : 'text-zinc-100';
  return (
    <div className={cls('font-semibold leading-none tracking-tight', size, color)}>
      {main}
      {dec && <span className="text-[0.62em] font-medium opacity-90">{dec}</span>}
    </div>
  );
}

export default function StatCard({ label, value, tone, delta, info, compact, children }) {
  return (
    <div className={cls('card flex flex-col px-3.5', compact ? 'py-2.5' : 'py-3')}>
      <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
        {label}
        {info && (
          <span title={info} className="cursor-help text-zinc-600"><Info size={11} /></span>
        )}
      </div>
      <div className="mt-2"><BigNumber text={value} tone={tone} /></div>
      {children}
      {!delta && !compact && <div className="mt-2 h-[16px]" />}
      {delta && (
        <div className={cls('mt-2 flex items-center gap-1 text-[11px]', delta.good ? 'text-gain' : 'text-loss')}>
          {delta.up ? <ArrowUp size={11} /> : <ArrowDown size={11} />}
          <span>{delta.text}</span>
          <span className="text-zinc-500">past 30d</span>
        </div>
      )}
    </div>
  );
}
