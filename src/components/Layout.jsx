import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { BookOpen, BarChart3, Check, ChevronDown, Filter, LayoutDashboard, List, LogOut, RefreshCw, Settings, Wallet, X , Clock} from 'lucide-react';
import { useAuthActions } from '@convex-dev/auth/react';
import { useJournal } from '../context/JournalContext.jsx';
import { RANGES, activeFilterCount, sessionNames } from '../lib/analytics.js';import { cls, money } from '../lib/format.js';
import { ChipToggle, Modal, Popover, Segmented, TagInput, Field } from './ui.jsx';

const NAV = [
  ['/', 'Dashboard', LayoutDashboard],
  ['/trades', 'Trades', List],
  ['/journal', 'Journal', BookOpen],
  ['/reports', 'Reports', BarChart3],
  ['/sessions', 'Sessions', Clock],
  ['/accounts', 'Accounts', Wallet],
];

export const isLive = (a) => a.lastSync && Date.now() - new Date(a.lastSync).getTime() < 15 * 60 * 1000;

function AccountSelect() {
  const { accounts, selectedIds, setSelectedIds, isAll, scopeAccounts, symbol } = useJournal();
  const label = isAll ? 'All accounts' : scopeAccounts.length === 1 ? scopeAccounts[0].name : `${scopeAccounts.length} accounts`;
  const toggle = (id) => setSelectedIds(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  return (
    <Popover
      width="w-72"
      button={(open) => (
        <button className={cls('btn min-w-[150px] justify-between', open && 'border-zinc-500')}>
          <span className="flex items-center gap-2"><Wallet size={13} className="text-accent" />{label}</span>
          <ChevronDown size={13} className="text-zinc-500" />
        </button>
      )}
    >
      <div className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Analytics for</div>
      <button onClick={() => setSelectedIds([])} className={cls('flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-sm hover:bg-zinc-800', isAll && 'bg-zinc-800/70')}>
        <span className="font-medium text-zinc-100">All accounts</span>
        {isAll && <Check size={14} className="text-accent" />}
      </button>
      <div className="my-1 border-t border-line" />
      {accounts.length === 0 && <div className="px-2 py-3 text-xs text-zinc-500">No accounts yet — add one on the Accounts page.</div>}
      {accounts.map((a) => {
        const on = selectedIds.includes(a.id);
        return (
          <button key={a.id} onClick={() => toggle(a.id)} className={cls('flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-zinc-800', on && 'bg-zinc-800/70')}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: a.color }} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-zinc-100">{a.name}</span>
              <span className="block truncate text-[11px] text-zinc-500">
                {a.login || '—'} · {a.type} · {money(a.balance ?? 0, { symbol })}
              </span>
            </span>
            <span className={cls('h-1.5 w-1.5 rounded-full', isLive(a) ? 'bg-gain' : 'bg-zinc-600')} title={isLive(a) ? 'EA is pushing data' : 'EA has not pushed recently'} />
            {on && <Check size={14} className="text-accent" />}
          </button>
        );
      })}
      <div className="mt-1 px-2 text-[10px] text-zinc-600">Tick several accounts to combine them.</div>
    </Popover>
  );
}

const ago = (ms) => {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};

// Press to download only what changed since the last Sync. Nothing polls in the background.
function SyncButton() {
  const { sync, syncing, lastSyncAt } = useJournal();
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(i); }, []);
  return (
    <button className="btn" onClick={() => sync()} disabled={syncing} title="Download new trades and changes from your journal">
      <RefreshCw size={13} className={cls(syncing && 'animate-spin', 'text-accent')} />
      {syncing ? 'Syncing…' : 'Sync'}
      <span className="hidden text-[11px] font-normal text-zinc-500 md:inline">{lastSyncAt ? ago(lastSyncAt) : 'never'}</span>
    </button>
  );
}

function UserMenu() {
  const { me, sync } = useJournal();
  const { signOut } = useAuthActions();
  const initial = (me?.name || me?.email || '?').trim()[0]?.toUpperCase();
  return (
    <Popover width="w-64" button={
      <button className="grid h-8 w-8 place-items-center overflow-hidden rounded-full border border-line bg-panel2 text-xs font-semibold text-zinc-200 hover:border-zinc-500" title={me?.username || me?.email}>
        {me?.image ? <img src={me.image} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : initial}
      </button>
    }>
      {(close) => (
        <div>
          <div className="px-1 pb-2">
            <div className="truncate text-sm font-medium text-zinc-100">{me?.name || 'Signed in'}</div>
            <div className="truncate text-[11px] text-zinc-500">{me?.username || me?.email}</div>
          </div>
          <button className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-[13px] text-zinc-300 hover:bg-zinc-800" onClick={() => { close(); sync({ full: true }); }}>
            <RefreshCw size={13} /> Re-download everything
          </button>
          <button className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-[13px] text-zinc-300 hover:bg-zinc-800" onClick={() => signOut()}>
            <LogOut size={13} /> Sign out
          </button>
        </div>
      )}
    </Popover>
  );
}

function FilterButton() {
const { filters, setFilters, scopedTrades, settings, sessions } = useJournal();  const n = activeFilterCount(filters);
  const symbols = useMemo(() => [...new Set(scopedTrades.map((t) => t.symbol))].sort(), [scopedTrades]);
  const setups = useMemo(() => [...new Set([...(settings.setups || []), ...scopedTrades.map((t) => t.setup).filter(Boolean), 'Untagged'])], [settings, scopedTrades]);
  const tags = useMemo(() => [...new Set(scopedTrades.flatMap((t) => t.tags || []))].sort(), [scopedTrades]);
  const set = (k, v) => setFilters({ ...filters, [k]: v });
  return (
    <Popover width="w-80" button={<button className={cls('btn', n && 'border-accent/60 text-accent')} title="Filters"><Filter size={13} />{n ? n : ''}</button>}>
      <div className="max-h-[70vh] space-y-3 overflow-auto pr-1">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-zinc-100">Filters</span>
          {n > 0 && <button className="text-[11px] text-zinc-400 hover:text-white" onClick={() => setFilters({})}>Clear all</button>}
        </div>
        <Field label="Direction"><Segmented options={['All', 'Long', 'Short']} value={filters.direction || 'All'} onChange={(v) => set('direction', v)} /></Field>
        <Field label="Result"><Segmented options={['All', 'Wins', 'Losses']} value={filters.result || 'All'} onChange={(v) => set('result', v)} /></Field>
        <Field label="Reviewed"><Segmented options={['All', 'Reviewed', 'Unreviewed']} value={filters.reviewed || 'All'} onChange={(v) => set('reviewed', v)} /></Field>
        <Field label="Symbols"><ChipToggle options={symbols} value={filters.symbols || []} onChange={(v) => set('symbols', v)} /></Field>
<Field label="Session (opened, Kenyan time)"><ChipToggle options={sessionNames(sessions)} value={filters.sessions || []} onChange={(v) => set('sessions', v)} /></Field>        <Field label="Setups"><ChipToggle options={setups} value={filters.setups || []} onChange={(v) => set('setups', v)} /></Field>
        {tags.length > 0 && <Field label="Tags"><ChipToggle options={tags} value={filters.tags || []} onChange={(v) => set('tags', v)} /></Field>}
      </div>
    </Popover>
  );
}

function SettingsModal({ onClose }) {
  const { settings, saveSettings } = useJournal();
  return (
    <Modal title="Journal settings" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Currency symbol (display only)">
          <input className="input w-24" value={settings.currencySymbol || '$'} maxLength={3} onChange={(e) => saveSettings({ currencySymbol: e.target.value })} />
        </Field>
        <Field label="Setups / playbook"><TagInput value={settings.setups || []} onChange={(v) => saveSettings({ setups: v })} placeholder="Add a setup and press Enter" /></Field>
        <Field label="Mistake types"><TagInput value={settings.mistakes || []} onChange={(v) => saveSettings({ mistakes: v })} placeholder="Add a mistake type and press Enter" /></Field>
        <p className="text-[11px] leading-relaxed text-zinc-500">Setups and mistakes appear as options when you review a trade. Everything is stored on your own server.</p>
      </div>
    </Modal>
  );
}

function RangeBar() {
  const { range, setRange, custom, setCustom } = useJournal();
  return (
    <div className="flex flex-wrap items-center gap-1 text-[13px]">
      {RANGES.map((r) => (
        <button key={r} onClick={() => setRange(r)}
          className={cls('rounded-md px-2.5 py-1.5 font-medium transition', range === r ? 'bg-zinc-700/70 text-white ring-1 ring-zinc-600' : 'text-zinc-400 hover:text-zinc-100')}>{r}</button>
      ))}
      {range === 'Custom' && (
        <div className="ml-2 flex items-center gap-1.5">
          <input type="date" className="input !w-auto !py-1 text-xs" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
          <span className="text-zinc-600">→</span>
          <input type="date" className="input !w-auto !py-1 text-xs" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
        </div>
      )}
    </div>
  );
}

export default function Layout({ children }) {
  const { pathname } = useLocation();
  const { accounts, error, setFilters, filters } = useJournal();
  const [settings, setSettings] = useState(false);
  const analyticsPage = pathname !== '/accounts';
  const liveCount = accounts.filter(isLive).length;
  const nFilters = activeFilterCount(filters);

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2">
          <div className="flex items-center gap-2 pr-2">
            <div className="grid h-7 w-7 place-items-center rounded-md bg-accent text-sm font-black text-black">TJ</div>
            <span className="text-sm font-semibold tracking-tight text-zinc-100">Trade Journal</span>
          </div>
          <nav className="flex items-center gap-1">
            {NAV.map(([to, label, Icon]) => (
              <NavLink key={to} to={to} end={to === '/'}
                className={({ isActive }) => cls('flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition', isActive ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-100')}>
                <Icon size={14} />{label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 text-[11px] text-zinc-500 lg:flex" title="MT5 terminals that had pushed data within 15 minutes of your last Sync">
              <span className={cls('h-1.5 w-1.5 rounded-full', liveCount ? 'bg-gain' : 'bg-zinc-600')} />
              MT5 {liveCount}/{accounts.length} live
            </span>
            <SyncButton />
            <AccountSelect />
            <FilterButton />
            <button className="btn" onClick={() => setSettings(true)} title="Settings"><Settings size={13} /></button>
            <UserMenu />
          </div>
        </div>
        {analyticsPage && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 px-3 py-1">
            <RangeBar />
            {nFilters > 0 && (
              <button className="chip !border-accent/50 text-accent" onClick={() => setFilters({})}>{nFilters} filter{nFilters > 1 ? 's' : ''} active <X size={11} /></button>
            )}
          </div>
        )}
      </header>
      {error && <div className="border-b border-loss/40 bg-loss/10 px-4 py-2 text-xs text-loss">{error}</div>}
      <main className="flex-1 p-4">{children}</main>
      {settings && <SettingsModal onClose={() => setSettings(false)} />}
    </div>
  );
}
