import type { Lang } from '../types';

export function num(n: number | string | null | undefined): string {
  const v = Number(n || 0);
  return Math.round(v).toLocaleString('en-US').replace(/,/g, ' ');
}

const localeOf = (lang: Lang) => (lang === 'ru' ? 'ru-RU' : lang === 'en' ? 'en-GB' : 'uz-UZ');

export function fmtDate(ts: number | null | undefined, lang: Lang): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtDateTime(ts: number | null | undefined, lang: Lang): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString(localeOf(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function fmtClock(ts: number | null | undefined, lang: Lang): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleTimeString(localeOf(lang), { hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(ts: number | null | undefined, lang: Lang): string {
  if (!ts) return '—';
  const diff = Math.round((ts - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(localeOf(lang), { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(diff, 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day');
  if (abs < 86400 * 365) return rtf.format(Math.round(diff / (86400 * 30)), 'month');
  return rtf.format(Math.round(diff / (86400 * 365)), 'year');
}

// "05:23" or "1:02:03"
export function fmtCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (x: number) => String(x).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function fmtDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function pct(p: number): string {
  const v = p * 100;
  if (v >= 10) return `${v.toFixed(1)}%`;
  if (v >= 1) return `${v.toFixed(2)}%`;
  return `${v.toFixed(3)}%`;
}

export type ConditionKey = 'fn' | 'mw' | 'ft' | 'ww' | 'bs';
export function conditionKey(q: string): ConditionKey {
  switch (q) {
    case 'Factory New': return 'fn';
    case 'Minimal Wear': return 'mw';
    case 'Field-Tested': return 'ft';
    case 'Well-Worn': return 'ww';
    default: return 'bs';
  }
}

export function initials(name: string): string {
  return (name || '?').slice(0, 2).toUpperCase();
}
