// Stand-in for the Convex client used only by the UI test harness: same method names, in-memory data.
import { generateDemo } from '../convex/demoData.js';

// The "server" survives page reloads (like a real backend would) by living in sessionStorage.
const saved = sessionStorage.getItem('mock-server');
let state;
if (saved) {
  state = JSON.parse(saved);
} else {
  const d = generateDemo();
  const BASE = Date.now() - 3600_000;
  state = {
    accounts: d.accounts.map(({ apiKey, ...a }) => ({ ...a, apiKeyPrefix: 'demo', lastSync: Date.now() - 20000 })),
    trades: d.trades.map((t, i) => ({ ...t, updatedAt: BASE + i })),
    open: d.open, balanceOps: d.balanceOps, journal: d.journal,
    settings: { currencySymbol: '$', setups: ['Breakout', 'Pullback'], mistakes: ['FOMO', 'Moved stop'] },
  };
  sessionStorage.setItem('mock-server', JSON.stringify(state));
}
const persistServer = () => sessionStorage.setItem('mock-server', JSON.stringify(state));
const calls = [];
window.__mock = {
  calls,
  state,
  addTrade() { // simulates the EA pushing one new closed trade
    const src = state.trades[state.trades.length - 1];
    state.trades.push({ ...src, id: 'new-' + state.trades.length, ticket: 999000 + state.trades.length, net: 321.5, profit: 321.5, closeTime: new Date().toISOString(), openTime: new Date(Date.now() - 600000).toISOString(), updatedAt: Date.now() });
    persistServer();
  },
};
const log = (name, args) => calls.push({ name, ...args });

export const backend = {
  me: async () => { log('me'); return { id: 'u1', email: 'owner@example.com', name: 'Owner', image: null }; },
  meta: async () => { log('meta'); const { accounts, open, balanceOps, journal, settings } = state; return JSON.parse(JSON.stringify({ accounts, open, balanceOps, journal, settings })); },
  pull: async (since, limit = 500) => {
    const rows = state.trades.filter((t) => t.updatedAt >= since).sort((a, b) => a.updatedAt - b.updatedAt);
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    log('pull', { since, returned: page.length });
    return { trades: JSON.parse(JSON.stringify(page)), hasMore, nextSince: page.length ? page[page.length - 1].updatedAt : since };
  },
  createAccount: async (b) => { log('createAccount', { b: Object.keys(b) }); },
  updateAccount: async () => {}, rotateKey: async () => {}, deleteAccount: async () => {},
  updateTrade: async (id, patch) => { log('updateTrade', { id, patch: Object.keys(patch) }); const t = state.trades.find((x) => x.id === id); Object.assign(t, patch, { updatedAt: Date.now() }); persistServer(); },
  saveJournal: async (date, patch) => { log('saveJournal', { date, patch: Object.keys(patch) }); },
  saveSettings: async () => {},
  upload: async () => ({ url: '' }), loadDemo: async () => {}, removeDemo: async () => {},
};
export const api = backend;
export const convexApi = { auth: {} };
