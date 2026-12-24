import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { backend } from '../lib/api.js';
import { EMPTY_DATA, loadCache, runSync, saveCache } from '../lib/syncEngine.js';
import { DEFAULT_SESSIONS, applyFilters, computeStats, rangeBounds } from '../lib/analytics.js';
const Ctx = createContext(null);
export const useJournal = () => useContext(Ctx);

const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

export function JournalProvider({ children }) {
  const [data, setData] = useState(EMPTY_DATA);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);
  const [me, setMe] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState(null);
  const [selectedIds, setSelectedIds] = useState(() => load('tj.accounts', [])); // [] = all accounts
  const [range, setRange] = useState(() => load('tj.range', 'All Time'));
  const [custom, setCustom] = useState(() => load('tj.custom', { from: '', to: '' }));
  const [filters, setFilters] = useState(() => load('tj.filters', {}));
  const [tradeId, setTradeId] = useState(null); // trade open in the drawer

  const cursorRef = useRef(0);
  const meRef = useRef(null);
  const dataRef = useRef(EMPTY_DATA);
  const busyRef = useRef(false);
  const persistTimer = useRef(null);

  // The ref is updated synchronously so a Sync that starts right after a cache load sees the loaded trades.
  const commit = useCallback((next) => { dataRef.current = next; setData(next); }, []);
  const mutate = useCallback((fn) => commit(fn(dataRef.current)), [commit]);

  const apply = useCallback((cache) => {
    cursorRef.current = cache.cursor || 0;
    commit({
      accounts: cache.accounts || [], trades: cache.trades || [], balanceOps: cache.balanceOps || [],
      open: cache.open || [], journal: cache.journal || {}, settings: cache.settings || EMPTY_DATA.settings,
    });
    setLastSyncAt(cache.lastSync || null);
  }, [commit]);

  const persist = useCallback(() => {
    clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      if (!meRef.current) return;
      saveCache(meRef.current.id, { ...dataRef.current, cursor: cursorRef.current, lastSync: Date.now() });
    }, 600);
  }, []);

  /** Press-to-sync: downloads only what changed since last time. `full` re-downloads everything. */
  const sync = useCallback(async ({ full = false } = {}) => {
    if (busyRef.current || !meRef.current) return;
    busyRef.current = true;
    setSyncing(true);
    try {
      const { cache } = await runSync({ cursor: cursorRef.current, trades: dataRef.current.trades }, { full });
      apply(cache);
      setError(null);
      await saveCache(meRef.current.id, cache);
    } catch (e) {
      setError(e?.data || e?.message || 'Sync failed');
    } finally {
      busyRef.current = false;
      setSyncing(false);
    }
  }, [apply]);

  // On open: show the saved copy instantly, then do one incremental Sync.
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const u = await backend.me();
        if (dead) return;
        meRef.current = u;
        setMe(u);
        const cached = u ? await loadCache(u.id) : null;
        if (cached && !dead) apply(cached);
      } catch (e) {
        setError(e?.data || e?.message || 'Could not reach Convex');
      } finally {
        if (!dead) setLoaded(true);
      }
      if (!dead) sync();
    })();
    return () => { dead = true; };
  }, [apply, sync]);

  useEffect(() => store('tj.accounts', selectedIds), [selectedIds]);
  useEffect(() => store('tj.range', range), [range]);
  useEffect(() => store('tj.custom', custom), [custom]);
  useEffect(() => store('tj.filters', filters), [filters]);

  // accounts in scope: selection, or every enabled account when nothing is selected
  const accounts = data.accounts;
  const scopeIds = useMemo(() => {
    const valid = selectedIds.filter((id) => accounts.some((a) => a.id === id));
    return valid.length ? valid : accounts.filter((a) => a.enabled !== false).map((a) => a.id);
  }, [selectedIds, accounts]);
  const scopeAccounts = useMemo(() => accounts.filter((a) => scopeIds.includes(a.id)), [accounts, scopeIds]);
  const isAll = selectedIds.filter((id) => accounts.some((a) => a.id === id)).length === 0;

  const scopedTrades = useMemo(() => data.trades.filter((t) => scopeIds.includes(t.accountId)), [data.trades, scopeIds]);
  const scopedOpen = useMemo(() => data.open.filter((t) => scopeIds.includes(t.accountId)), [data.open, scopeIds]);

  const [from, to] = useMemo(() => rangeBounds(range, custom), [range, custom]);

    const sessions = data.settings.sessions?.length ? data.settings.sessions : DEFAULT_SESSIONS;

  const trades = useMemo(() => {
    const inRange = scopedTrades.filter((t) => {
      const c = new Date(t.closeTime);
      return c >= from && c < to;
    });
        return applyFilters(inRange, filters, sessions).sort((a, b) => new Date(a.closeTime) - new Date(b.closeTime));
  }, [scopedTrades, from, to, filters, sessions]);

  // capital at the start of the range = starting balances + P&L realised before it
  const capital0 = useMemo(() => {
    const start = scopeAccounts.reduce((s, a) => s + (Number(a.startBalance) || 0), 0);
    const prior = scopedTrades.filter((t) => new Date(t.closeTime) < from).reduce((s, t) => s + t.net, 0);
    return start + prior;
  }, [scopeAccounts, scopedTrades, from]);

  const stats = useMemo(() => computeStats(trades, capital0), [trades, capital0]);

  // same stats as they stood 30 days ago, for the "past 30d" deltas
  const prevStats = useMemo(() => {
    const cut = Date.now() - 30 * 86400000;
    const old = trades.filter((t) => new Date(t.closeTime).getTime() <= cut);
    if (!old.length || old.length === trades.length) return null;
    return computeStats(old, capital0);
  }, [trades, capital0]);

  const symbol = data.settings.currencySymbol || '$';

  /* ----- mutations: applied locally at once, then sent to Convex ----- */
  const fail = useCallback((e) => { setError(e?.data || e?.message || 'Save failed'); sync(); }, [sync]);

  const updateTrade = useCallback(async (id, patch) => {
    mutate((d) => ({ ...d, trades: d.trades.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
    persist();
    try { await backend.updateTrade(id, patch); } catch (e) { fail(e); }
  }, [fail, persist, mutate]);

  const saveJournal = useCallback(async (date, patch) => {
    mutate((d) => ({ ...d, journal: { ...d.journal, [date]: { ...(d.journal[date] || {}), ...patch } } }));
    persist();
    try { await backend.saveJournal(date, patch); } catch (e) { fail(e); }
  }, [fail, persist, mutate]);

  const saveSettings = useCallback(async (patch) => {
    mutate((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
    persist();
    try { await backend.saveSettings(patch); } catch (e) { fail(e); }
  }, [fail, persist, mutate]);

  const value = {
    ...data, loaded, error, me, syncing, lastSyncAt, sync, refresh: sync,
    selectedIds, setSelectedIds, scopeIds, scopeAccounts, isAll,
    range, setRange, custom, setCustom, from, to,
    filters, setFilters,sessions,
    allTrades: data.trades, trades, scopedTrades, scopedOpen, capital0, stats, prevStats, symbol,
    tradeId, setTradeId, updateTrade, saveJournal, saveSettings,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
