export const pad = (n) => String(n).padStart(2, '0');

// Local-date key (YYYY-MM-DD) for a Date or ISO string
export const dayKey = (d) => {
  const x = d instanceof Date ? d : new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
export const parseDayKey = (k) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function money(v, { sign = false, decimals = 2, symbol = '$' } = {}) {
  if (v == null || Number.isNaN(v)) return '—';
  const abs = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const s = v < 0 ? '-' : sign && v > 0 ? '+' : '';
  return `${s}${symbol}${abs}`;
}
export const moneyCompact = (v, symbol = '$') => {
  const a = Math.abs(v);
  const s = v < 0 ? '-' : '';
  if (a >= 1e6) return `${s}${symbol}${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e4) return `${s}${symbol}${(a / 1e3).toFixed(1)}k`;
  return `${s}${symbol}${Math.round(a).toLocaleString('en-US')}`;
};
export const pct = (v, d = 1, sign = false) => (v == null || Number.isNaN(v) ? '—' : `${sign && v > 0 ? '+' : ''}${v.toFixed(d)}%`);
export const fixed = (v, d = 2) => (v == null || !Number.isFinite(v) ? (v === Infinity ? '∞' : '—') : v.toFixed(d));

export function duration(sec) {
  if (sec == null || Number.isNaN(sec)) return '—';
  sec = Math.round(sec);
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m`;
  return `${sec}s`;
}

export const fmtDate = (iso) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}`;
};
export const fmtDateTime = (iso) => {
  const d = new Date(iso);
  return `${fmtDate(iso)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fmtLongDate = (key) =>
  parseDayKey(key).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export const priceFmt = (v) => (v == null || v === 0 ? '—' : Math.abs(v) >= 100 ? v.toFixed(2) : v.toFixed(5));
export const cls = (...a) => a.filter(Boolean).join(' ');
export const pnlColor = (v) => (v > 0 ? 'text-gain' : v < 0 ? 'text-loss' : 'text-zinc-400');

// Kenyan time (Africa/Nairobi, UTC+3) regardless of the browser's own time zone.
const EAT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Nairobi', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
export const fmtEAT = (iso) => {
  const p = Object.fromEntries(EAT.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour === '24' ? '00' : p.hour}:${p.minute}`;
};
