export type AdCurrency = 'UZS' | 'USD';
export type AdStoredStatus = 'draft' | 'published' | 'paused';
export type AdStatus = 'draft' | 'scheduled' | 'published' | 'paused' | 'expired';

export interface AdPrize {
  position: 1 | 2 | 3;
  enabled: boolean;
  amount: number;
}

export interface Advertisement {
  id: number;
  title: string;
  headline: string;
  description: string;
  bannerUrl: string | null;
  bannerMobileUrl: string | null;
  startsAt: number;
  endsAt: number;
  currency: AdCurrency;
  prizes: AdPrize[];
  prizeMessage: string;
  totalPrize: number;
  status: AdStatus;
  storedStatus: AdStoredStatus;
  createdAt: number;
  updatedAt: number;
  publishedAt: number | null;
}

export const AD_STATUS_TONE: Record<AdStatus, 'slate' | 'blue' | 'green' | 'amber' | 'red'> = {
  draft: 'slate',
  scheduled: 'blue',
  published: 'green',
  paused: 'amber',
  expired: 'red',
};

export function formatPrize(amount: number, currency: AdCurrency): string {
  const value = Math.max(0, Math.round(Number(amount) || 0));
  return `${value.toLocaleString('en-US')} ${currency}`;
}

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
}

// Splits milliseconds into whole days, hours, minutes and seconds (never negative).
export function splitCountdown(ms: number): CountdownParts {
  const totalMs = Math.max(0, Number.isFinite(ms) ? ms : 0);
  const totalSeconds = Math.floor(totalMs / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    totalMs,
  };
}

export function pad2(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, '0');
}

// Explicit DD.MM.YYYY HH:mm format so campaign dates are unambiguous in every language.
export function formatAdDate(ts: number, withTime = true): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  const date = `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
  return withTime ? `${date} ${p(d.getHours())}:${p(d.getMinutes())}` : date;
}
