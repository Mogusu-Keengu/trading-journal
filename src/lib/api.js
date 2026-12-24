import { api as fn } from '../../convex/_generated/api.js';
import { convex } from './convexClient.js';

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj?.[k] !== undefined).map((k) => [k, obj[k]]));

const TRADE_FIELDS = ['setup', 'tags', 'mistakes', 'emotion', 'rating', 'notes', 'attachments'];
const JOURNAL_FIELDS = ['plan', 'bias', 'review', 'lessons', 'mood', 'followedPlan', 'grade'];
const SETTINGS_FIELDS = ['currencySymbol', 'setups', 'mistakes', 'sessions'];
const ACCOUNT_FIELDS = ['name', 'login', 'server', 'type', 'currency', 'startBalance', 'color', 'rules', 'enabled'];

// Same method names the pages already use; everything now goes to Convex.
export const backend = {
  me: () => convex.query(fn.users.me, {}),
  meta: () => convex.query(fn.sync.meta, {}),
  pull: (since, limit = 500) => convex.query(fn.sync.pull, { since, limit }),

  createAccount: (b) => convex.mutation(fn.accounts.create, { ...pick(b, [...ACCOUNT_FIELDS, 'apiKeyHash', 'apiKeyPrefix']) }),
  updateAccount: (id, b) => convex.mutation(fn.accounts.update, { id, ...pick(b, ACCOUNT_FIELDS) }),
  rotateKey: (id, apiKeyHash, apiKeyPrefix) => convex.mutation(fn.accounts.rotateKey, { id, apiKeyHash, apiKeyPrefix }),
  deleteAccount: (id) => convex.mutation(fn.accounts.remove, { id }),

  updateTrade: (id, patch) => convex.mutation(fn.trades.update, { id, patch: pick(patch, TRADE_FIELDS) }),
  saveJournal: (date, patch) => convex.mutation(fn.journal.save, { date, patch: pick(patch, JOURNAL_FIELDS) }),
  saveSettings: (patch) => convex.mutation(fn.settings.save, { patch: pick(patch, SETTINGS_FIELDS) }),

  async upload(dataUrl) {
    const blob = await (await fetch(dataUrl)).blob();
    const uploadUrl = await convex.mutation(fn.files.generateUploadUrl, {});
    const res = await fetch(uploadUrl, { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob });
    if (!res.ok) throw new Error('Upload failed');
    const { storageId } = await res.json();
    return { url: await convex.mutation(fn.files.urlFor, { storageId }) };
  },

  loadDemo: () => convex.mutation(fn.demo.load, {}),
  removeDemo: () => convex.mutation(fn.demo.remove, {}),
};
export const api = backend;
export { fn as convexApi };
