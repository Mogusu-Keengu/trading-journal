import { get, set, del } from 'idb-keyval';
import { backend } from './api.js';

/**
 * Local-first copy of your journal.
 *
 * Trades live in IndexedDB. "Sync" downloads only what changed since the last Sync (cursor = the newest
 * `updatedAt` we have seen), so after the first full download each press moves a handful of rows.
 * The small tables (accounts, deposits, floating positions, journal, settings) are re-read whole.
 */
const KEY = (userId) => `tj-cache-v2:${userId}`;

export const EMPTY_DATA = {
  accounts: [], trades: [], balanceOps: [], open: [], journal: {},
  settings: { currencySymbol: '$', setups: [], mistakes: [] },
};

export async function loadCache(userId) {
  try {
    const c = await get(KEY(userId));
    return c && c.v === 2 ? c : null;
  } catch { return null; }
}
export async function saveCache(userId, cache) {
  try { await set(KEY(userId), { v: 2, ...cache }); } catch { /* private mode etc.: app still works, just re-downloads */ }
}
export async function clearCache(userId) {
  try { await del(KEY(userId)); } catch { /* ignore */ }
}

/** Pull everything new. `cache` = { trades, cursor } (or null for a full download). Returns the next cache. */
export async function runSync(cache, { full = false } = {}) {
  // A cursor without the trades it belongs to would silently hide history, so in that case start over.
  const empty = !cache || (cache.cursor > 0 && (cache.trades?.length ?? 0) === 0);
  const fresh = full || empty;
  const meta = await backend.meta();
  let since = fresh ? 0 : cache.cursor || 0;
  const map = new Map(fresh ? [] : cache.trades.map((t) => [t.id, t]));
  let pulled = 0;
  for (let i = 0; i < 500; i++) { // 500 pages x 500 trades is far beyond any journal
    const page = await backend.pull(since, 500);
    for (const t of page.trades) map.set(t.id, t);
    pulled += page.trades.length;
    since = page.nextSince;
    if (!page.hasMore) break;
  }
  const accountIds = new Set(meta.accounts.map((a) => a.id));
  const trades = [...map.values()].filter((t) => accountIds.has(t.accountId)); // drops trades of deleted accounts
  return {
    pulled,
    cache: {
      cursor: since,
      trades,
      accounts: meta.accounts,
      open: meta.open,
      balanceOps: meta.balanceOps,
      journal: meta.journal,
      settings: meta.settings,
      lastSync: Date.now(),
    },
  };
}
