import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, CalendarClock, Megaphone, Sparkles, Trophy, X } from 'lucide-react';
import clsx from 'clsx';
import { get } from '../lib/api';
import { useT } from '../i18n';
import { onEvent } from '../lib/realtime';
import { formatAdDate, formatPrize, pad2, splitCountdown, type Advertisement } from '../lib/advertisements';

const SEEN_PREFIX = 'mirsa_ad_seen_';
const seenKey = (ad: Advertisement) => `${SEEN_PREFIX}${ad.id}_${ad.updatedAt}`;

function hasSeen(ad: Advertisement): boolean {
  try { return sessionStorage.getItem(seenKey(ad)) === '1'; } catch { return false; }
}

function markSeen(ad: Advertisement) {
  try { sessionStorage.setItem(seenKey(ad), '1'); } catch { /* storage blocked */ }
}

const TROPHY_LAYERS = [-18, -12, -6, 0, 6, 12, 18];

const PLACE_STYLE = {
  1: {
    medal: 'from-amber-100 via-gold-400 to-amber-700 text-ink-950 shadow-[0_0_26px_-4px_rgba(247,207,77,0.9)]',
    text: 'text-amber-100',
    glow: '0 0 22px rgba(247,207,77,0.6)',
    row: 'border-amber-300/25 bg-gradient-to-r from-amber-300/[0.13] via-amber-300/[0.03] to-transparent',
  },
  2: {
    medal: 'from-slate-100 via-slate-300 to-slate-500 text-ink-950 shadow-[0_0_22px_-4px_rgba(226,232,240,0.7)]',
    text: 'text-slate-100',
    glow: '0 0 20px rgba(226,232,240,0.4)',
    row: 'border-slate-300/20 bg-gradient-to-r from-slate-300/[0.10] via-slate-300/[0.02] to-transparent',
  },
  3: {
    medal: 'from-orange-200 via-orange-400 to-amber-700 text-ink-950 shadow-[0_0_22px_-4px_rgba(251,146,60,0.7)]',
    text: 'text-orange-200',
    glow: '0 0 20px rgba(251,146,60,0.45)',
    row: 'border-orange-300/20 bg-gradient-to-r from-orange-400/[0.11] via-orange-400/[0.02] to-transparent',
  },
} as const;

function Trophy3D() {
  return (
    <div className="ad-trophy-float" aria-hidden="true">
      <div className="ad-trophy-orbit" />
      <div className="ad-trophy-halo" />
      <div className="ad-trophy">
        {TROPHY_LAYERS.map((z, i) => {
          const front = i === TROPHY_LAYERS.length - 1;
          return (
            <div key={z} className="ad-trophy-layer" style={{ transform: `translateZ(${z}px)` }}>
              <Trophy
                size={136}
                strokeWidth={1.15}
                className={front ? 'text-gold-200' : 'text-amber-700'}
                fill={front ? 'rgba(250,212,92,0.42)' : 'rgba(120,53,15,0.5)'}
                style={{ filter: front ? 'drop-shadow(0 0 20px rgba(247,207,77,0.85)) drop-shadow(0 14px 18px rgba(0,0,0,0.55))' : 'brightness(0.6)' }}
              />
            </div>
          );
        })}
        <span className="ad-trophy-star"><Sparkles size={18} /></span>
      </div>
      <div className="ad-trophy-shadow" />
    </div>
  );
}

// Ticks with the real clock. `serverOffset` corrects for clock differences between the browser and the server.
function useCountdown(endsAt: number, serverOffset: number, onExpire?: () => void) {
  const [remaining, setRemaining] = useState(() => Math.max(0, endsAt - (Date.now() + serverOffset)));
  const expireRef = useRef(onExpire);
  expireRef.current = onExpire;
  const firedRef = useRef(false);
  useEffect(() => {
    firedRef.current = false;
    const tick = () => {
      const ms = Math.max(0, endsAt - (Date.now() + serverOffset));
      setRemaining(ms);
      if (ms <= 0 && !firedRef.current) {
        firedRef.current = true;
        expireRef.current?.();
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [endsAt, serverOffset]);
  return splitCountdown(remaining);
}

function AdCreative({ ad, onClose, onLeaderboard, preview = false, serverOffset = 0, onExpire }: {
  ad: Advertisement; onClose: () => void; onLeaderboard?: () => void; preview?: boolean; serverOffset?: number; onExpire?: () => void;
}) {
  const { t } = useT();
  const enabledPrizes = [...ad.prizes].filter((p) => p.enabled).sort((a, b) => a.position - b.position);
  const countdown = useCountdown(ad.endsAt, serverOffset, preview ? undefined : onExpire);
  const desktopBanner = ad.bannerUrl || ad.bannerMobileUrl;
  const mobileBanner = ad.bannerMobileUrl || ad.bannerUrl;
  const units = [
    { key: 'days', value: pad2(countdown.days), label: t('advert.countdownDays') },
    { key: 'hours', value: pad2(countdown.hours), label: t('advert.countdownHours') },
    { key: 'minutes', value: pad2(countdown.minutes), label: t('advert.countdownMinutes') },
    { key: 'seconds', value: pad2(countdown.seconds), label: t('advert.countdownSeconds') },
  ];

  return (
    <div className="relative w-full overflow-hidden rounded-[26px] border border-violet-400/30 bg-[#06040d] shadow-[0_0_0_1px_rgba(255,255,255,0.04),0_36px_120px_-28px_rgba(168,85,247,0.9)]">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-violet-600/35 blur-[90px]" />
        <div className="absolute -right-20 bottom-0 h-64 w-64 rounded-full bg-fuchsia-500/20 blur-[90px]" />
        <div className="absolute inset-0 opacity-[0.16]" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.15) 1px, transparent 1px)', backgroundSize: '38px 38px', maskImage: 'radial-gradient(ellipse at 30% 30%, black 10%, transparent 75%)' }} />
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-fuchsia-300/80 to-transparent" />

      {desktopBanner && (
        <div className="relative hidden aspect-video w-full overflow-hidden sm:block">
          <img src={desktopBanner} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#06040d] to-transparent" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-violet-900/15 to-transparent" />
        </div>
      )}
      {mobileBanner && (
        <div className={clsx('relative w-full overflow-hidden sm:hidden', ad.bannerMobileUrl ? 'aspect-[4/5]' : 'aspect-video')}>
          <img src={mobileBanner} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#06040d] to-transparent" />
        </div>
      )}

      <button type="button" onClick={onClose} aria-label={t('advert.close')}
        className="absolute right-3 top-3 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/60 text-slate-200 backdrop-blur transition hover:border-fuchsia-300/60 hover:bg-fuchsia-500/20 hover:text-white">
        <X size={17} />
      </button>

      <div className="relative grid gap-2 px-4 pb-5 pt-3 sm:px-7 sm:pb-7 sm:pt-5 md:grid-cols-[215px_1fr] md:gap-5 md:pt-5">
        <div className="flex items-center justify-center md:min-h-[310px]">
          <Trophy3D />
        </div>

        <div className="relative flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-400/35 bg-fuchsia-500/10 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.16em] text-fuchsia-200 sm:px-3 sm:text-[10px] sm:tracking-[0.2em]">
              <Megaphone size={12} />{t('advert.eventBadge')}
            </span>
            {preview && (
              <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.16em] text-slate-300">{t('advert.previewBadge')}</span>
            )}
          </div>

          <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.2em] text-violet-300/85 sm:text-[11px]">{ad.title}</p>
          <h2 className="mt-1.5 bg-gradient-to-r from-white via-violet-100 to-fuchsia-200 bg-clip-text font-display text-[22px] font-black leading-[1.08] tracking-tight text-transparent sm:text-[30px]">
            {ad.headline}
          </h2>
          {ad.description && <p className="mt-2.5 text-[13px] leading-relaxed text-slate-300/90 sm:text-sm">{ad.description}</p>}

          {enabledPrizes.length > 0 && (
            <div className="mt-4 space-y-2">
              {enabledPrizes.map((p) => {
                const style = PLACE_STYLE[p.position];
                return (
                  <div key={p.position} className={clsx('flex items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2 sm:gap-3 sm:px-3.5 sm:py-2.5', style.row)}>
                    <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                      <span className={clsx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-display text-[11px] font-black sm:h-8 sm:w-8 sm:text-xs', style.medal)}>{p.position}</span>
                      <span className="whitespace-nowrap text-[9px] font-extrabold uppercase tracking-[0.1em] text-slate-200 sm:text-[11px] sm:tracking-[0.14em]">{t(`advert.place_${p.position}` as any)}</span>
                    </div>
                    <span className={clsx('whitespace-nowrap font-tech text-[15px] font-bold sm:text-xl', style.text)} style={{ textShadow: style.glow }}>
                      {formatPrize(p.amount, ad.currency)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {ad.prizeMessage && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-violet-400/25 bg-violet-500/[0.08] px-3 py-2.5 text-xs leading-relaxed text-violet-100 sm:px-3.5 sm:text-[13px]">
              <Sparkles size={14} className="mt-0.5 shrink-0 text-fuchsia-300" />
              <span className="whitespace-pre-wrap">{ad.prizeMessage}</span>
            </div>
          )}

          <div className="ad-countdown mt-3.5 sm:mt-4" role="timer" aria-label={t('advert.countdownLabel')} data-countdown-seconds={Math.floor(countdown.totalMs / 1000)}>
            {units.map((unit) => (
              <div key={unit.key} className="ad-countdown-cell">
                <b>{unit.value}</b>
                <span>{unit.label}</span>
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-slate-300 sm:text-xs">
            <CalendarClock size={15} className="shrink-0 text-fuchsia-300" />
            <span>{t('advert.deadline', { date: formatAdDate(ad.endsAt) })}</span>
          </div>

          <div className="mt-4 flex flex-col-reverse gap-2 sm:mt-5 sm:flex-row sm:items-center">
            <button type="button" onClick={onClose}
              className="rounded-xl border border-white/12 bg-white/[0.03] px-4 py-2.5 text-sm font-semibold text-slate-300 transition hover:border-white/25 hover:text-white">
              {t('advert.close')}
            </button>
            <button type="button" onClick={onLeaderboard || onClose}
              className="group inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 via-fuchsia-500 to-violet-400 px-5 py-3 text-sm font-extrabold uppercase tracking-[0.08em] text-white shadow-[0_0_42px_-10px_rgba(217,70,239,0.95)] transition hover:brightness-110 active:scale-[0.98]">
              {t('advert.viewLeaderboard')}
              <ArrowRight size={17} className="transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function useBodyLock(open: boolean) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);
}

// Global popup for visitors and players. It fetches the active campaign from the server and
// shows each campaign once per browser session after it is closed.
export function AdvertisementPopup() {
  const location = useLocation();
  const navigate = useNavigate();
  const [ad, setAd] = useState<Advertisement | null>(null);
  const [open, setOpen] = useState(false);
  const [serverOffset, setServerOffset] = useState(0);
  const inAdmin = location.pathname.startsWith('/admin');

  const load = useCallback(async () => {
    if (inAdmin) { setOpen(false); return; }
    try {
      const res = await get<{ advertisement: Advertisement | null; now?: number }>('/api/advertisements/active');
      const fetchedOffset = typeof res.now === 'number' ? res.now - Date.now() : 0;
      setServerOffset(fetchedOffset);
      const next = res.advertisement;
      if (!next) { setOpen(false); return; }
      if (Date.now() + fetchedOffset >= next.endsAt || next.status !== 'published' || hasSeen(next)) return;
      setAd(next);
      setOpen(true);
    } catch { /* the page stays usable when the request fails */ }
  }, [inAdmin]);

  useEffect(() => { void load(); }, [load, location.pathname]);

  useEffect(() => onEvent((e) => {
    if (e.type === 'advertisement:update') void load();
  }), [load]);

  useBodyLock(open);

  const close = () => {
    if (ad) markSeen(ad);
    setOpen(false);
  };
  const viewLeaderboard = () => {
    if (ad) markSeen(ad);
    setOpen(false);
    navigate('/leaderboard');
  };

  return createPortal(
    <AnimatePresence>
      {open && ad && (
        <motion.div key="ad-popup" className="ad-popup-backdrop fixed inset-0 z-[95] flex items-start justify-center overflow-y-auto p-3 sm:items-center sm:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <motion.div initial={{ opacity: 0, scale: 0.92, y: 28 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', stiffness: 250, damping: 26 }} className="my-auto w-full max-w-[780px]">
            <AdCreative ad={ad} onClose={close} onLeaderboard={viewLeaderboard} serverOffset={serverOffset} onExpire={() => setOpen(false)} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

// Preview window used by the admin panel. It shows the same creative as the public popup.
export function AdPreviewModal({ ad, open, onClose }: { ad: Advertisement | null; open: boolean; onClose: () => void }) {
  useBodyLock(open && !!ad);
  // Escape closes only the preview and does not reach the editor modal behind it.
  useEffect(() => {
    if (!open || !ad) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, ad, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && ad && (
        <motion.div key="ad-preview" className="ad-popup-backdrop fixed inset-0 z-[140] flex items-start justify-center overflow-y-auto p-3 sm:items-center sm:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
          <motion.div initial={{ opacity: 0, scale: 0.92, y: 28 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', stiffness: 250, damping: 26 }} className="my-auto w-full max-w-[780px]">
            <AdCreative ad={ad} preview onClose={onClose} onLeaderboard={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
