import React, { useMemo, useState } from 'react';
import { Check, Copy, KeyRound, Plus, RefreshCw, Trash2, Database } from 'lucide-react';
import { useJournal } from '../context/JournalContext.jsx';
import { api } from '../lib/api.js';
import { newKeyPair } from '../lib/keys.js';
import { convexUrl } from '../lib/convexClient.js';
import { dailyMap } from '../lib/analytics.js';
import { cls, dayKey, money, pnlColor } from '../lib/format.js';
import { Field, Modal } from '../components/ui.jsx';
import { isLive } from '../components/Layout.jsx';

const COLORS = ['#4ade80', '#60a5fa', '#fbbf24', '#f472b6', '#a78bfa', '#fb923c', '#22d3ee', '#f87171'];

function Progress({ label, value, max, danger }) {
  const p = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px]"><span className="text-zinc-400">{label}</span><span className="text-zinc-300">{value.toFixed(2)}% / {max}%</span></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800"><div className={cls('h-full rounded-full', danger ? (p > 80 ? 'bg-loss' : 'bg-amber-400') : 'bg-gain')} style={{ width: `${p}%` }} /></div>
    </div>
  );
}

function CopyBtn({ text }) {
  const [ok, setOk] = useState(false);
  return (
    <button className="btn !px-2 !py-1" onClick={() => { navigator.clipboard?.writeText(text); setOk(true); setTimeout(() => setOk(false), 1200); }}>
      {ok ? <Check size={12} className="text-gain" /> : <Copy size={12} />}
    </button>
  );
}

function AccountForm({ initial, onClose, onCreated }) {
  const { refresh } = useJournal();
  const [f, setF] = useState({ name: '', login: '', server: '', type: 'live', currency: 'USD', startBalance: '', color: COLORS[0], profitTarget: '', maxDailyLoss: '', maxTotalLoss: '', ...initial });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    setBusy(true);
    setErr('');
    try {
      const rules = f.type === 'prop' ? { profitTarget: Number(f.profitTarget) || 0, maxDailyLoss: Number(f.maxDailyLoss) || 0, maxTotalLoss: Number(f.maxTotalLoss) || 0 } : null;
      const body = {
        name: f.name, login: f.login ? Number(f.login) : null, server: f.server || undefined, type: f.type, currency: f.currency,
        color: f.color, startBalance: Number(f.startBalance) || 0, rules,
      };
      if (initial?.id) {
        await api.updateAccount(initial.id, body);
        await refresh();
        onClose();
      } else {
        const kp = await newKeyPair();
        await api.createAccount({ ...body, apiKeyHash: kp.apiKeyHash, apiKeyPrefix: kp.apiKeyPrefix });
        await refresh();
        onCreated?.({ name: f.name, key: kp.key });
        onClose();
      }
    } catch (e) {
      setErr(e?.data || e?.message || 'Could not save');
      setBusy(false);
    }
  };
  return (
    <Modal title={initial?.id ? 'Edit account' : 'Add MT5 account'} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name" className="col-span-2"><input className="input" value={f.name} onChange={set('name')} placeholder="e.g. Prime ECN - Live" autoFocus /></Field>
        <Field label="MT5 login"><input className="input" value={f.login || ''} onChange={set('login')} placeholder="optional, auto-detected" inputMode="numeric" /></Field>
        <Field label="Server"><input className="input" value={f.server} onChange={set('server')} placeholder="optional" /></Field>
        <Field label="Type">
          <select className="input" value={f.type} onChange={set('type')}><option value="live">Live</option><option value="demo">Demo</option><option value="prop">Prop firm / funded</option></select>
        </Field>
        <Field label="Starting balance"><input className="input" value={f.startBalance} onChange={set('startBalance')} placeholder="auto from first deposit" inputMode="decimal" /></Field>
        {f.type === 'prop' && (
          <>
            <Field label="Profit target %"><input className="input" value={f.profitTarget || ''} onChange={set('profitTarget')} placeholder="10" /></Field>
            <Field label="Max daily loss %"><input className="input" value={f.maxDailyLoss || ''} onChange={set('maxDailyLoss')} placeholder="5" /></Field>
            <Field label="Max total loss %"><input className="input" value={f.maxTotalLoss || ''} onChange={set('maxTotalLoss')} placeholder="10" /></Field>
          </>
        )}
        <Field label="Colour" className="col-span-2">
          <div className="flex gap-2">{COLORS.map((c) => <button key={c} onClick={() => setF({ ...f, color: c })} className={cls('h-6 w-6 rounded-full border-2', f.color === c ? 'border-white' : 'border-transparent')} style={{ background: c }} />)}</div>
        </Field>
      </div>
      {err && <div className="mt-3 text-xs text-loss">{String(err)}</div>}
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!f.name || busy} onClick={submit}>{initial?.id ? 'Save' : 'Create account'}</button>
      </div>
    </Modal>
  );
}

function KeyModal({ info, onClose }) {
  return (
    <Modal title={`API key for "${info.name}"`} onClose={onClose}>
      <p className="text-[13px] leading-relaxed text-zinc-300">
        Copy this key into the EA's <code className="rounded bg-zinc-800 px-1">InpApiKey</code> input now.
        <b className="text-amber-300"> It is shown only once</b> — only a fingerprint is stored. If you lose it, use the refresh button on the account to make a new one.
      </p>
      <div className="mt-3 flex items-center gap-2 rounded-md border border-line bg-panel2 p-2.5">
        <code className="min-w-0 flex-1 break-all font-mono text-xs text-zinc-100">{info.key}</code>
        <CopyBtn text={info.key} />
      </div>
      <div className="mt-5 flex justify-end"><button className="btn btn-primary" onClick={onClose}>I've copied it</button></div>
    </Modal>
  );
}

function AccountCard({ a, stats, onEdit, onKey }) {
  const { refresh, symbol } = useJournal();
  const live = isLive(a);
  const start = a.startBalance || 0;
  const rules = a.rules;
  const today = dayKey(new Date());
  const todayPnl = stats.dm.get(today)?.pnl || 0;
  const pnlPct = start ? (stats.net / start) * 100 : 0;
  const lossToday = start && todayPnl < 0 ? (-todayPnl / start) * 100 : 0;
  const ddFromStart = start && a.equity != null ? Math.max(0, ((start - a.equity) / start) * 100) : 0;

  return (
    <div className="card p-4">
      <div className="flex items-start gap-3">
        <span className="mt-1 h-3 w-3 rounded-full" style={{ background: a.color }} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-semibold text-zinc-100">{a.name}</span>
            <span className="chip uppercase">{a.type}</span>
            {a.demo && <span className="chip !border-amber-400/40 text-amber-300">sample data</span>}
            <span className={cls('chip', live ? '!border-gain/40 text-gain' : '')}><span className={cls('h-1.5 w-1.5 rounded-full', live ? 'bg-gain' : 'bg-zinc-600')} />{live ? 'EA live' : a.lastSync ? 'last sync ' + new Date(a.lastSync).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'waiting for EA'}</span>
          </div>
          <div className="mt-0.5 text-xs text-zinc-500">{a.login ? `#${a.login}` : 'login unknown'} · {a.server || 'server unknown'} {a.leverage ? `· 1:${a.leverage}` : ''}</div>
        </div>
        <div className="flex gap-1.5">
          <button className="btn" onClick={onEdit}>Edit</button>
          <button className="btn btn-danger" onClick={async () => { if (confirm(`Delete "${a.name}" and all its trades from the journal?`)) { await api.deleteAccount(a.id); refresh(); } }}><Trash2 size={13} /></button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[['Balance', money(a.balance ?? 0, { symbol })], ['Equity', money(a.equity ?? 0, { symbol })], ['Floating', money(a.floating ?? 0, { symbol, sign: true }), pnlColor(a.floating)], ['Journal P&L', money(stats.net, { symbol, sign: true }), pnlColor(stats.net)], ['Trades', `${stats.n}`]].map(([k, v, c]) => (
          <div key={k}><div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">{k}</div><div className={cls('mt-0.5 text-sm font-semibold text-zinc-100', c)}>{v}</div></div>
        ))}
      </div>

      {rules && (
        <div className="mt-4 grid gap-3 border-t border-line pt-3 sm:grid-cols-3">
          {rules.profitTarget > 0 && <Progress label="Profit target" value={Math.max(0, pnlPct)} max={rules.profitTarget} />}
          {rules.maxDailyLoss > 0 && <Progress label="Daily loss used" value={lossToday} max={rules.maxDailyLoss} danger />}
          {rules.maxTotalLoss > 0 && <Progress label="Total loss used" value={ddFromStart} max={rules.maxTotalLoss} danger />}
        </div>
      )}

      {!a.demo && (
        <div className="mt-4 rounded-md border border-line bg-panel2 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500"><KeyRound size={12} /> EA API key</div>
            <button
              className="btn !px-2 !py-1"
              title="Make a new key (the EA must be updated)"
              onClick={async () => {
                if (!confirm('Generate a new key? The EA on this account stops syncing until you paste the new key.')) return;
                const kp = await newKeyPair();
                await api.rotateKey(a.id, kp.apiKeyHash, kp.apiKeyPrefix);
                onKey({ name: a.name, key: kp.key });
                refresh();
              }}
            ><RefreshCw size={12} /> New key</button>
          </div>
          <code className="mt-1.5 block truncate font-mono text-xs text-zinc-300">{(a.apiKeyPrefix || 'tj_').padEnd(7, '_')}{'•'.repeat(24)}</code>
          <div className="mt-1 text-[11px] text-zinc-600">Keys are shown once, when created. Only a fingerprint is stored.</div>
        </div>
      )}
    </div>
  );
}

export default function Accounts() {
  const { accounts, allTrades, refresh } = useJournal();
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const hasDemo = accounts.some((a) => a.demo);
  const [keyInfo, setKeyInfo] = useState(null);
  const siteUrl = (convexUrl || '').replace('.convex.cloud', '.convex.site');

  const perAccount = useMemo(() => {
    const out = {};
    for (const a of accounts) {
      const mine = allTrades.filter((t) => t.accountId === a.id);
      out[a.id] = { n: mine.length, net: mine.reduce((x, t) => x + t.net, 0), dm: dailyMap(mine) };
    }
    return out;
  }, [accounts, allTrades]);

  return (
    <div className="mx-auto max-w-[1100px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-zinc-100">Accounts</h1>
          <p className="text-xs text-zinc-500">One entry per MT5 account. Every account gets its own API key for the sync EA.</p>
        </div>
        <div className="flex gap-2">
          {hasDemo
            ? <button className="btn" disabled={busy} onClick={async () => { setBusy(true); await api.removeDemo(); await refresh(); setBusy(false); }}><Trash2 size={13} /> Remove demo data</button>
            : <button className="btn" disabled={busy} onClick={async () => { setBusy(true); await api.loadDemo(); await refresh(); setBusy(false); }}><Database size={13} /> Load demo data</button>}
          <button className="btn btn-primary" onClick={() => setEditing({})}><Plus size={13} /> Add account</button>
        </div>
      </div>

      <div className="card p-4">
        <div className="card-title mb-2">Connect MT5 in 4 steps</div>
        <ol className="list-decimal space-y-1.5 pl-5 text-[13px] leading-relaxed text-zinc-300">
          <li>Add the account below. Its <b>API key</b> is shown once — copy it straight away.</li>
          <li>Copy <code className="rounded bg-zinc-800 px-1">mt5/TradeJournalSync.mq5</code> into your terminal's <code className="rounded bg-zinc-800 px-1">MQL5/Experts</code> folder (File → Open Data Folder) and compile it in MetaEditor (F7).</li>
          <li>In MT5: <b>Tools → Options → Expert Advisors</b> → tick <i>Allow WebRequest for listed URL</i> and add <code className="rounded bg-zinc-800 px-1">{siteUrl || 'https://YOUR-DEPLOYMENT.convex.site'}</code> (this is your Convex site URL, not the website address).</li>
          <li>Drag the EA onto any chart, paste the API key and that same Convex site URL, and make sure Algo Trading is on. Your full history is pushed on the first run, then each closed trade is pushed within seconds. Press <b>Sync</b> in the top bar to download new trades into this page.</li>
        </ol>
        <p className="mt-2 text-[11px] text-zinc-500">Repeat for each account (a terminal can only be logged into one account at a time, so run one terminal per account or switch the login and attach the EA with that account's key).</p>
      </div>

      {accounts.length === 0 && <div className="card px-6 py-10 text-center text-sm text-zinc-500">No accounts yet.</div>}
      {accounts.map((a) => (
        <AccountCard key={a.id} a={a} stats={perAccount[a.id] || { n: 0, net: 0, dm: new Map() }} onEdit={() => setEditing(a)} onKey={setKeyInfo} />
      ))}
      {editing && <AccountForm initial={editing.id ? editing : undefined} onClose={() => setEditing(null)} onCreated={setKeyInfo} />}
      {keyInfo && <KeyModal info={keyInfo} onClose={() => setKeyInfo(null)} />}
    </div>
  );
}
