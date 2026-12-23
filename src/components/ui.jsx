import React, { useEffect, useRef, useState } from 'react';
import { Star, X } from 'lucide-react';
import { cls } from '../lib/format.js';

export function useOutside(ref, onOutside) {
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onOutside(); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, onOutside]);
}

export function Popover({ button, children, align = 'right', width = 'w-72' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutside(ref, () => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      <div onClick={() => setOpen((o) => !o)}>{typeof button === 'function' ? button(open) : button}</div>
      {open && (
        <div className={cls('absolute z-40 mt-2 rounded-lg border border-line bg-panel p-3 shadow-2xl shadow-black/60', width, align === 'right' ? 'right-0' : 'left-0')}>
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  );
}

export function Modal({ title, onClose, children, width = 'max-w-lg' }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cls('max-h-[90vh] w-full overflow-auto rounded-xl border border-line bg-panel p-5 shadow-2xl', width)}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-zinc-100">{title}</h3>
          <button className="text-zinc-500 hover:text-zinc-200" onClick={onClose}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Stars({ value = 0, onChange, size = 16 }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange?.(value === n ? 0 : n)} className="text-zinc-600 hover:text-amber-300">
          <Star size={size} className={n <= value ? 'fill-amber-300 text-amber-300' : ''} />
        </button>
      ))}
    </div>
  );
}

// chips + free text. `suggestions` populate a datalist
export function TagInput({ value = [], onChange, suggestions = [], placeholder = 'Add…' }) {
  const [text, setText] = useState('');
  const id = useRef('dl' + Math.random().toString(36).slice(2)).current;
  const add = (v) => {
    v = v.trim();
    if (v && !value.includes(v)) onChange([...value, v]);
    setText('');
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-line bg-panel2 p-1.5">
      {value.map((t) => (
        <span key={t} className="chip">
          {t}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} className="text-zinc-500 hover:text-loss"><X size={11} /></button>
        </span>
      ))}
      <input
        list={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(text); }
          else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => text && add(text)}
        placeholder={value.length ? '' : placeholder}
        className="min-w-[80px] flex-1 bg-transparent px-1 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
      />
      <datalist id={id}>{suggestions.filter((s) => !value.includes(s)).map((s) => <option key={s} value={s} />)}</datalist>
    </div>
  );
}

export function ChipToggle({ options, value = [], onChange, single = false }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            key={o} type="button"
            onClick={() => onChange(single ? (on ? [] : [o]) : on ? value.filter((x) => x !== o) : [...value, o])}
            className={cls('rounded-full border px-2.5 py-0.5 text-[11px] transition', on ? 'border-accent/70 bg-accent/15 text-accent' : 'border-line bg-panel2 text-zinc-400 hover:text-zinc-200')}
          >{o}</button>
        );
      })}
    </div>
  );
}

export function Segmented({ options, value, onChange }) {
  return (
    <div className="inline-flex rounded-md border border-line bg-panel2 p-0.5">
      {options.map((o) => (
        <button key={o} type="button" onClick={() => onChange(o)}
          className={cls('rounded px-2.5 py-1 text-[11px] font-medium transition', value === o ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-zinc-200')}>{o}</button>
      ))}
    </div>
  );
}

export function Empty({ title, children, icon }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      {icon}
      <div className="text-sm font-medium text-zinc-300">{title}</div>
      <div className="max-w-md text-xs leading-relaxed text-zinc-500">{children}</div>
    </div>
  );
}

export function Field({ label, children, className }) {
  return (
    <label className={cls('block', className)}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}
