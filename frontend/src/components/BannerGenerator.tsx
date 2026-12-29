import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Info, Loader2, RefreshCw, Save, Sparkles, X } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../i18n';
import { Button } from './ui';
import type { AdCurrency, AdPrize } from '../lib/advertisements';
import {
  BANNER_DIMENSIONS,
  BANNER_STYLE_KEYS,
  BANNER_STYLE_PREVIEW,
  BANNER_THEME_KEYS,
  BANNER_THEME_SWATCH,
  composeBannerBlob,
  renderBanner,
  type BannerFormat,
  type BannerRenderOptions,
  type BannerStyle,
  type BannerThemeKey,
} from '../lib/bannerRenderer';

type Position = 1 | 2 | 3;
interface PrizeField { position: Position; enabled: boolean; amount: string }

const STYLE_LABEL: Record<BannerStyle, string> = {
  arena: 'bannerGen.styleArena',
  gold: 'bannerGen.styleGold',
  neon: 'bannerGen.styleNeon',
};
const STYLE_DESC: Record<BannerStyle, string> = {
  arena: 'bannerGen.styleArenaDesc',
  gold: 'bannerGen.styleGoldDesc',
  neon: 'bannerGen.styleNeonDesc',
};
const THEME_LABEL: Record<BannerThemeKey, string> = {
  violet: 'bannerGen.themeViolet',
  magenta: 'bannerGen.themeMagenta',
  ice: 'bannerGen.themeIce',
  gold: 'bannerGen.themeGold',
};

export interface BannerGeneratorProps {
  open: boolean;
  onClose: () => void;
  initialHeadline: string;
  initialPrizes: AdPrize[];
  currency: AdCurrency;
  existingAd: boolean;
  onSave: (blob: Blob, format: BannerFormat) => Promise<void>;
}

export function BannerGenerator({ open, onClose, initialHeadline, initialPrizes, currency, existingAd, onSave }: BannerGeneratorProps) {
  const { t } = useT();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [headline, setHeadline] = useState('');
  const [prizes, setPrizes] = useState<PrizeField[]>([
    { position: 1, enabled: true, amount: '' },
    { position: 2, enabled: false, amount: '' },
    { position: 3, enabled: false, amount: '' },
  ]);
  const [style, setStyle] = useState<BannerStyle>('arena');
  const [theme, setTheme] = useState<BannerThemeKey>('violet');
  const [format, setFormat] = useState<BannerFormat>('desktop');
  const [variant, setVariant] = useState(0);
  const [rendering, setRendering] = useState(true);
  const [renderError, setRenderError] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Reset the designer to the current advertisement values each time it opens.
  useEffect(() => {
    if (!open) return;
    setHeadline(initialHeadline.trim() || t('advert.headlinePlaceholder'));
    setPrizes([1, 2, 3].map((position) => {
      const source = initialPrizes.find((p) => p.position === position);
      return { position: position as Position, enabled: source?.enabled ?? position === 1, amount: source && source.amount > 0 ? String(source.amount) : '' };
    }));
    setStyle('arena');
    setTheme('violet');
    setFormat('desktop');
    setVariant(0);
    setError('');
    setRenderError('');
    setSaving(false);
    setRendering(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        if (!saving) onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, saving, onClose]);

  const renderOptions: BannerRenderOptions = {
    format,
    style,
    theme,
    headline: headline.trim() || t('advert.headlinePlaceholder'),
    prizes: prizes.map((p) => ({ position: p.position, enabled: p.enabled, amount: Math.max(0, Math.round(Number(p.amount) || 0)) })),
    currency,
    badgeText: t('advert.eventBadge'),
    placeLabels: { 1: t('advert.place_1'), 2: t('advert.place_2'), 3: t('advert.place_3') },
    variant,
  };

  // Live preview is drawn by the same renderer that creates the saved image.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setRendering(true);
    setRenderError('');
    const timer = window.setTimeout(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      renderBanner(canvas, renderOptions)
        .then(() => { if (!cancelled) setRendering(false); })
        .catch(() => {
          if (cancelled) return;
          setRendering(false);
          setRenderError(t('bannerGen.errRender'));
        });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, headline, prizes, style, theme, format, variant, currency, t]);

  function togglePrize(position: Position, enabled: boolean) {
    if (position === 1) return;
    setPrizes((list) => list.map((p) => (p.position === position ? { ...p, enabled } : p)));
    setError('');
  }

  function setAmount(position: Position, amount: string) {
    setPrizes((list) => list.map((p) => (p.position === position ? { ...p, amount } : p)));
    setError('');
  }

  function validate(): string {
    if (headline.trim().length < 2) return t('bannerGen.errHeadline');
    const first = prizes.find((p) => p.position === 1);
    if (!first?.enabled) return t('bannerGen.errFirstPrize');
    if (prizes.some((p) => p.enabled && !(Number(p.amount) >= 1))) return t('bannerGen.errPrizeAmount');
    return '';
  }

  async function saveBanner() {
    if (saving || rendering) return;
    const problem = validate();
    if (problem) { setError(problem); return; }
    setSaving(true);
    setError('');
    try {
      const blob = await composeBannerBlob(renderOptions);
      await onSave(blob, format);
      onClose();
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      setError(message && !/^[A-Z_]+$/.test(message) ? message : t('bannerGen.errRender'));
    } finally {
      setSaving(false);
    }
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div key="banner-gen" className="fixed inset-0 z-[130] flex overflow-y-auto bg-black/80 p-3 backdrop-blur-md sm:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}>
          <motion.div initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }} role="dialog" aria-modal="true" aria-label={t('bannerGen.title')}
            className="relative m-auto flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-violet-400/25 bg-[#08040f] shadow-[0_0_0_1px_rgba(255,255,255,0.04),0_40px_120px_-30px_rgba(168,85,247,0.9)]">
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3.5 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-fuchsia-500/12 text-fuchsia-300 ring-1 ring-fuchsia-400/30"><Sparkles size={17} /></span>
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-bold tracking-wide text-white sm:text-base">{t('bannerGen.title')}</h3>
                  <p className="hidden truncate text-xs text-slate-400 sm:block">{t('bannerGen.subtitle')}</p>
                </div>
              </div>
              <button type="button" onClick={() => { if (!saving) onClose(); }} aria-label={t('advert.close')}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-slate-300 transition hover:border-fuchsia-300/50 hover:text-white">
                <X size={17} />
              </button>
            </header>

            <div className="thin-scrollbar flex-1 overflow-y-auto p-4 sm:p-5">
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-100/85 sm:text-xs">
                <Info size={15} className="mt-0.5 shrink-0 text-amber-300" />
                <p><b className="font-semibold text-amber-100">{t('bannerGen.noticeTitle')}</b> {t('bannerGen.notice')}</p>
              </div>

              <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:gap-5">
                <div className="space-y-4">
                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                    <span className="label">{t('bannerGen.headline')}</span>
                    <input className="input" maxLength={120} value={headline} onChange={(e) => { setHeadline(e.target.value); setError(''); }}
                      placeholder={t('advert.headlinePlaceholder')} aria-label={t('bannerGen.headline')} />
                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="label mb-0">{t('bannerGen.prizes')}</span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gold-300/80">{currency}</span>
                    </div>
                    <div className="mt-2.5 space-y-2">
                      {prizes.map((p) => (
                        <div key={p.position} className={clsx('grid grid-cols-[1fr_auto] items-center gap-2.5 rounded-xl border px-3 py-2 transition',
                          p.enabled ? 'border-gold-400/20 bg-gold-400/[0.04]' : 'border-white/[0.06] bg-black/20 opacity-70')}>
                          <label className="flex cursor-pointer items-center gap-2.5">
                            <input type="checkbox" className="h-4 w-4 accent-gold-400" checked={p.enabled} disabled={p.position === 1}
                              onChange={(e) => togglePrize(p.position, e.target.checked)} />
                            <span className="font-display text-[11px] font-bold tracking-wide text-white">{t(`advert.place_${p.position}` as any)}</span>
                          </label>
                          <div className="relative w-[150px]">
                            <input className="input h-9 w-full py-1.5 pr-12 text-right font-tech font-bold disabled:cursor-not-allowed disabled:opacity-50" type="number" min={1} step={1} inputMode="numeric"
                              placeholder="0" value={p.amount} disabled={!p.enabled}
                              aria-label={`${t(`advert.place_${p.position}` as any)} — ${t('bannerGen.amount')}`}
                              onChange={(e) => setAmount(p.position, e.target.value)} />
                            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-gold-300/70">{currency}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{t('bannerGen.currencyHint', { currency })}</p>
                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                    <span className="label">{t('bannerGen.style')}</span>
                    <div className="space-y-2">
                      {BANNER_STYLE_KEYS.map((key) => (
                        <button key={key} type="button" onClick={() => setStyle(key)}
                          className={clsx('flex w-full items-center gap-3 rounded-xl border px-2.5 py-2 text-left transition',
                            style === key ? 'border-fuchsia-400/60 bg-fuchsia-500/10 shadow-[0_0_24px_-10px_rgba(217,70,239,0.8)]' : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20')}>
                          <span className="h-10 w-16 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-ink-950">
                            {BANNER_STYLE_PREVIEW[key]
                              ? <img src={BANNER_STYLE_PREVIEW[key]} alt="" className="h-full w-full object-cover" draggable={false} />
                              : <span className="block h-full w-full" style={{ background: 'radial-gradient(circle at 72% 38%, #f7cf4d 0 9%, transparent 10%), radial-gradient(circle at 70% 45%, #d946ef, #5b21b6 38%, #080414 74%)' }} />}
                          </span>
                          <span className="min-w-0">
                            <b className="block text-xs font-bold text-white">{t(STYLE_LABEL[key] as any)}</b>
                            <small className="mt-0.5 block text-[10px] leading-snug text-slate-400">{t(STYLE_DESC[key] as any)}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                    <span className="label">{t('bannerGen.theme')}</span>
                    <div className="grid grid-cols-2 gap-2">
                      {BANNER_THEME_KEYS.map((key) => (
                        <button key={key} type="button" onClick={() => setTheme(key)}
                          className={clsx('flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition',
                            theme === key ? 'border-gold-400/60 bg-gold-400/10 text-white' : 'border-white/[0.07] bg-white/[0.02] text-slate-300 hover:border-white/20')}>
                          <span className="h-5 w-5 shrink-0 rounded-full border border-white/25"
                            style={{ background: `linear-gradient(135deg, ${BANNER_THEME_SWATCH[key].from}, ${BANNER_THEME_SWATCH[key].to})`, boxShadow: `0 0 14px ${BANNER_THEME_SWATCH[key].from}` }} />
                          {t(THEME_LABEL[key] as any)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                    <span className="label">{t('bannerGen.format')}</span>
                    <div className="grid grid-cols-2 gap-2">
                      {(['desktop', 'mobile'] as const).map((key) => (
                        <button key={key} type="button" onClick={() => setFormat(key)}
                          className={clsx('rounded-xl border px-3 py-2.5 text-left transition',
                            format === key ? 'border-fuchsia-400/60 bg-fuchsia-500/10 text-white' : 'border-white/[0.07] bg-white/[0.02] text-slate-300 hover:border-white/20')}>
                          <b className="block text-[11px] font-bold">{t(key === 'desktop' ? 'bannerGen.formatDesktop' : 'bannerGen.formatMobile')}</b>
                          <small className="mt-0.5 block text-[10px] leading-snug text-slate-400">{t(key === 'desktop' ? 'bannerGen.desktopShort' : 'bannerGen.mobileShort')}</small>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex min-w-0 flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-[11px] font-bold uppercase tracking-[0.16em] text-gold-300">{t('bannerGen.preview')}</span>
                    <span className="font-tech text-xs font-semibold text-slate-400">
                      {t('bannerGen.dimensions', { width: BANNER_DIMENSIONS[format].width, height: BANNER_DIMENSIONS[format].height })}
                    </span>
                  </div>
                  <div className="relative flex min-h-[230px] flex-1 items-center justify-center overflow-hidden rounded-2xl border border-white/10 p-3"
                    data-banner-rendering={rendering ? '1' : '0'} data-banner-format={format}
                    style={{ background: 'radial-gradient(circle at 50% 35%, rgba(88,28,135,0.38), #05020b 72%)' }}>
                    <canvas ref={canvasRef} aria-label={t('bannerGen.preview')} role="img" data-banner-canvas="1"
                      className={clsx('h-auto w-auto max-w-full rounded-xl shadow-2xl', format === 'mobile' ? 'max-h-[50vh]' : 'max-h-[44vh]')} />
                    {rendering && (
                      <div className="absolute inset-0 flex items-center justify-center gap-2 rounded-2xl bg-black/50 text-xs font-semibold text-violet-200">
                        <Loader2 className="h-4 w-4 animate-spin" />{t('bannerGen.rendering')}
                      </div>
                    )}
                  </div>
                  {renderError && <p className="text-xs text-red-300">{renderError}</p>}
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    {t(format === 'mobile' ? 'bannerGen.formatMobileHint' : 'bannerGen.formatDesktopHint')}
                  </p>
                </div>
              </div>
            </div>

            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] px-4 py-3 sm:px-5">
              {error && <div className="w-full rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-200 sm:order-first">{error}</div>}
              <p className="hidden max-w-[48%] text-[11px] leading-snug text-slate-500 xl:block">
                {existingAd ? t('bannerGen.saveHintExisting') : t('bannerGen.saveHintNew')}
              </p>
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" icon={<RefreshCw size={14} />} disabled={saving || rendering}
                  onClick={() => { setVariant((v) => v + 1); setError(''); }}>
                  {t('bannerGen.regenerate')}
                </Button>
                <Button variant="gold" size="sm" icon={<Save size={14} />} loading={saving} disabled={rendering}
                  onClick={() => void saveBanner()}>
                  {saving ? t('bannerGen.saving') : t('bannerGen.save')}
                </Button>
              </div>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
