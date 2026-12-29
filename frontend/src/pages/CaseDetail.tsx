import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Boxes, Coins, History, ShoppingCart, Sparkles, Store, Timer } from 'lucide-react';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { ApiError, get, post } from '../lib/api';
import { useErr } from '../lib/useError';
import { fmtDateTime, num, pct } from '../lib/format';
import { RARITY_HEX, RARITY_RANK } from '../lib/constants';
import { sfx } from '../lib/sound';
import type { CaseInfo, CasePoolItem, Item, Rarity } from '../types';
import { Button, ErrorBox, Field, Modal, RarityBadge, SectionTitle, Skeleton } from '../components/ui';
import { CaseArt } from '../components/CaseArt';
import { UploadButton } from '../components/UploadButton';
import { ItemViewer } from '../components/three/Viewers';
import { ItemArt } from '../components/ItemIcon';
import { ItemCard, splitName } from '../components/ItemCard';

interface Detail {
  case: CaseInfo;
  pool: CasePoolItem[];
  raritySummary: { rarity: Rarity; probability: number; color: string; count: number }[];
}
interface OpenResult {
  openingId: number;
  inventoryId: number;
  item: Item;
  case: { slug: string; price: number; animation: string };
  balance: number;
  xpGained: number;
}
interface HistoryRow { id: number; price: number; createdAt: number; caseSlug: string; glowColor: string; item: Item }

const ITEM_W = 128;
const GAP = 8;

function buildReel(pool: CasePoolItem[], winner: Item): CasePoolItem[] {
  const total = pool.reduce((s, p) => s + p.probability, 0) || 1;
  const pick = () => {
    let r = Math.random() * total;
    for (const p of pool) { r -= p.probability; if (r <= 0) return p; }
    return pool[pool.length - 1];
  };
  const arr: CasePoolItem[] = [];
  for (let i = 0; i < 60; i++) arr.push(pick());
  arr[54] = { ...winner, weight: 0, probability: 0 };
  return arr;
}

export function CaseDetailPage() {
  const { slug } = useParams();
  const { t, lang } = useT();
  const errText = useErr();
  const user = useApp((s) => s.user)!;
  const setCredits = useApp((s) => s.setCredits);
  const toast = useApp((s) => s.toast);
  const quality = user.quality || 'high';

  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [opening, setOpening] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'reel' | 'reveal'>('idle');
  const [result, setResult] = useState<OpenResult | null>(null);
  const [reel, setReel] = useState<CasePoolItem[]>([]);
  const [caseOpen, setCaseOpen] = useState(0);
  const [insufficient, setInsufficient] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [listPrice, setListPrice] = useState('');
  const [listError, setListError] = useState('');
  const [busy, setBusy] = useState('');
  const [sold, setSold] = useState(false);

  const [track, setTrack] = useState<HTMLDivElement | null>(null);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await get<Detail>(`/api/cases/${slug}`);
      setDetail(res);
    } catch {
      setError('CASE_NOT_FOUND');
    }
  }, [slug]);

  const loadHistory = useCallback(async () => {
    try {
      const res = await get<{ items: HistoryRow[] }>('/api/cases/openings/mine?limit=8');
      setHistory(res.items);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { load(); loadHistory(); }, [load, loadHistory, slug]);
  useEffect(() => () => { timersRef.current.forEach((id) => window.clearTimeout(id)); }, []);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const finishReel = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearTimers();
    setPhase('reveal');
    setCaseOpen(1);
    if (result) sfx.reveal(RARITY_RANK[result.item.rarity]);
  }, [result]);

  // Spin the reel towards the server-chosen item.
  useEffect(() => {
    if (phase !== 'reel' || !result || !track) return;
    const el = track;
    const containerW = el.parentElement?.clientWidth || 800;
    const step = ITEM_W + GAP;
    const offset = 54 * step + ITEM_W / 2 - containerW / 2 + (Math.random() - 0.5) * ITEM_W * 0.5;
    el.style.transition = 'none';
    el.style.transform = 'translateX(0px)';
    const raf = requestAnimationFrame(() => {
      el.style.transition = 'transform 6.3s cubic-bezier(0.12, 0.82, 0.1, 1)';
      el.style.transform = `translateX(${-offset}px)`;
    });
    // Ticking sound that slows down as the reel stops.
    let cancelled = false;
    const tick = (delay: number) => {
      const id = window.setTimeout(() => {
        if (cancelled) return;
        sfx.tick();
        if (delay < 420) tick(delay * 1.13);
      }, delay);
      timersRef.current.push(id);
    };
    tick(60);
    const finish = window.setTimeout(() => { if (!cancelled) finishReel(); }, 6450);
    timersRef.current.push(finish);
    return () => { cancelled = true; cancelAnimationFrame(raf); };
  }, [phase, result, finishReel, track]);

  async function openCase(again?: unknown) {
    if (!detail || opening || (again !== true && phase !== 'idle')) return;
    if (user.credits < detail.case.price) { setInsufficient(true); return; }
    setOpening(true);
    try {
      const res = await post<OpenResult>(`/api/cases/${detail.case.slug}/open`);
      setCredits(res.balance);
      setSold(false);
      setResult(res);
      setReel(buildReel(detail.pool, res.item));
      finishedRef.current = false;
      setPhase('reel');
      sfx.open();
      loadHistory();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'INSUFFICIENT_CREDITS') setInsufficient(true);
      else { toast(errText(e), 'error'); sfx.error(); }
    } finally { setOpening(false); }
  }

  function closeReveal() {
    clearTimers();
    finishedRef.current = true;
    setPhase('idle');
    setResult(null);
    setCaseOpen(0);
    setListOpen(false);
  }

  async function openAgain() {
    const again = result;
    closeReveal();
    if (!detail) return;
    // Wait a tick for state to settle, then start the next opening.
    window.setTimeout(() => { void openCase(true); }, 60);
    void again;
  }

  async function sellToBot() {
    if (!result || busy) return;
    setBusy('bot');
    try {
      const res = await post<{ amount: number; balance: number }>('/api/bot/sell', { inventoryId: result.inventoryId });
      setCredits(res.balance);
      setSold(true);
      sfx.coin();
      toast(t('inventory.sellDone', { amount: num(res.amount) }), 'gold');
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }

  async function submitListing() {
    if (!result) return;
    const price = Math.round(Number(listPrice));
    setListError('');
    if (!Number.isFinite(price) || price < 1) { setListError(t('errors.VALIDATION')); return; }
    setBusy('list');
    try {
      await post('/api/market/list', { inventoryId: result.inventoryId, price });
      toast(t('inventory.listDone'), 'success');
      setSold(true);
      setListOpen(false);
      closeReveal();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'PRICE_OUT_OF_RANGE') {
        setListError(`${t('errors.PRICE_OUT_OF_RANGE')} (${num(e.data?.min || 0)} — ${num(e.data?.max || 0)} CR)`);
      } else setListError(errText(e));
    } finally { setBusy(''); }
  }

  const avgValue = useMemo(() => {
    if (!detail) return 0;
    return detail.pool.reduce((s, p) => s + p.probability * p.baseValue, 0);
  }, [detail]);

  if (error) {
    return (
      <div className="mx-auto max-w-lg">
        <ErrorBox text={t('errors.CASE_NOT_FOUND')} onRetry={load} />
        <div className="mt-4 text-center"><Link to="/cases"><Button variant="outline">{t('common.back')}</Button></Link></div>
      </div>
    );
  }
  if (!detail) return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <Skeleton className="h-[430px]" /><Skeleton className="h-[430px]" />
    </div>
  );

  const c = detail.case;
  const affordable = user.credits >= c.price;
  const rank = result ? RARITY_RANK[result.item.rarity] : 1;
  const glow = RARITY_HEX[result?.item.rarity || 'consumer'];

  return (
    <div className="space-y-6">
      <Link to="/cases" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-400 transition hover:text-gold-300"><ArrowLeft size={16} />{t('nav.cases')}</Link>

      <div className="grid gap-5 lg:grid-cols-[1.08fr_0.92fr]">
        {/* 3D stage */}
        <div className="relative overflow-hidden rounded-3xl border border-white/[0.08]" style={{ background: `radial-gradient(circle at 50% 35%, ${c.bgTo} 0%, ${c.bgFrom} 62%, #05060a 100%)` }}>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${c.glowColor}, transparent)` }} />
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-50 blur-[80px]" style={{ background: c.glowColor }} />

          <AnimatePresence mode="wait">
            {phase === 'reel' ? (
              <motion.div key="reel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="relative flex min-h-[430px] flex-col items-center justify-center px-3 py-6">
                <div className="mb-4 flex items-center gap-2 font-display text-sm font-bold uppercase tracking-[0.2em] text-white/85">
                  <Timer size={16} className="animate-pulse text-gold-300" />{t('cases.openingTitle')}
                </div>
                {/* Roulette */}
                <div className="relative w-full overflow-hidden rounded-2xl border border-white/10 bg-black/50 py-4">
                  <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[#07080c] to-transparent" />
                  <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[#07080c] to-transparent" />
                  <div className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-[3px] -translate-x-1/2 rounded-full bg-gold-400 shadow-[0_0_18px_4px_rgba(247,207,77,0.65)]" />
                  <div className="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2">
                    <div className="h-0 w-0 border-x-[8px] border-t-[10px] border-x-transparent border-t-gold-400" />
                  </div>
                  <div className="pointer-events-none absolute bottom-0 left-1/2 z-20 -translate-x-1/2">
                    <div className="h-0 w-0 border-x-[8px] border-b-[10px] border-x-transparent border-b-gold-400" />
                  </div>
                  <div ref={setTrack} className="reel-track" style={{ gap: GAP, paddingLeft: 4 }}>
                    {reel.map((it, i) => {
                      const col = RARITY_HEX[it.rarity];
                      const [, skin] = splitName(it.name);
                      return (
                        <div key={i} className="relative flex shrink-0 flex-col items-center overflow-hidden rounded-xl border px-2 pb-2 pt-3"
                          style={{ width: ITEM_W, borderColor: `${col}40`, background: `linear-gradient(180deg, ${col}22, rgba(8,10,15,0.96) 60%)` }}>
                          <ItemArt item={it} className="h-16 w-full" />
                          <div className="mt-1.5 w-full truncate text-center font-tech text-[11px] font-bold" style={{ color: it.color }}>{skin || it.name}</div>
                          <div className="mt-0.5 text-[9px] font-bold uppercase" style={{ color: col }}>{t(`rarity.${it.rarity}` as any)}</div>
                          <div className="rarity-bar" style={{ background: col }} />
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="mt-5 flex items-center gap-3">
                  <Button variant="outline" size="sm" onClick={finishReel}>{t('common.skip')}<ArrowRight size={14} /></Button>
                  <span className="hidden text-xs text-slate-500 sm:inline">{t('cases.cinematicHint')}</span>
                </div>
              </motion.div>
            ) : (
              <motion.div key="stage" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="relative">
                <div className="skin-stage z-[1] flex h-[430px] items-center justify-center p-6"><CaseArt uid={`d-${c.id}`} base={c.baseColor} glow={c.glowColor} className="max-h-full w-full max-w-md" />{user.isAdmin && <UploadButton kind="case" id={c.id} />}</div>
                <div className="pointer-events-none absolute bottom-4 left-1/2 z-[2] -translate-x-1/2 whitespace-nowrap rounded-full border border-white/10 bg-black/40 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/60 backdrop-blur">
                  {t(`case.${c.slug}.name` as any)}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Info panel */}
        <div className="flex flex-col gap-4">
          <div className="panel p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="chip text-[10px] font-bold uppercase tracking-wider" style={{ color: c.glowColor, borderColor: `${c.glowColor}55`, background: `${c.glowColor}14` }}>{t('cases.itemsInPool', { n: detail.pool.length })}</span>
                <h1 className="mt-2.5 font-display text-2xl font-black leading-tight text-white sm:text-3xl">{t(`case.${c.slug}.name` as any)}</h1>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{t(`case.${c.slug}.desc` as any)}</p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/[0.07] bg-black/25 px-3.5 py-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{t('cases.openPrice')}</div>
                <div className="mt-1 font-tech text-2xl font-black text-gold-200">{num(c.price)} <span className="text-xs text-gold-300/60">CR</span></div>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-black/25 px-3.5 py-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{t('cases.poolValue')}</div>
                <div className="mt-1 font-tech text-2xl font-black text-white">{num(avgValue)} <span className="text-xs text-slate-500">CR</span></div>
              </div>
            </div>

            <Button variant="gold" size="lg" className="mt-5 w-full pulse-ring" loading={opening} disabled={phase !== 'idle'} onClick={openCase} icon={<Sparkles size={19} />}>
              {t('cases.openFor', { price: num(c.price) })}
            </Button>
            <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5"><Coins size={13} className="text-gold-300" />{num(user.credits)} CR</span>
              {!affordable && <span className="font-semibold text-red-300">{t('errors.INSUFFICIENT_CREDITS')}</span>}
            </div>
          </div>

          <div className="panel p-5">
            <SectionTitle title={t('cases.dropChances')} />
            <div className="space-y-2.5">
              {detail.raritySummary.map((r) => (
                <div key={r.rarity}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-bold" style={{ color: r.color }}><span className="h-2 w-2 rounded-full" style={{ background: r.color }} />{t(`rarity.${r.rarity}` as any)}</span>
                    <span className="font-tech font-bold text-slate-200">{pct(r.probability)} <span className="text-[10px] font-normal text-slate-500">· {r.count}</span></span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(2, r.probability * 100)}%`, background: `linear-gradient(90deg, ${r.color}66, ${r.color})` }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 rounded-xl border border-white/[0.06] bg-black/25 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-400">{t('cases.fairNote')}</p>
          </div>
        </div>
      </div>

      {/* Pool */}
      <div>
        <SectionTitle title={t('cases.poolTitle')} subtitle={`${detail.pool.length} · ${t('rarity.special')} — ${t('rarity.consumer')}`} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {detail.pool.map((p) => (
            <ItemCard key={p.id} item={p} compact topRight={<span className="rounded-md border border-white/10 bg-black/60 px-1.5 py-0.5 font-tech text-[10px] font-bold" style={{ color: RARITY_HEX[p.rarity] }}>{pct(p.probability)}</span>} />
          ))}
        </div>
      </div>

      {/* History */}
      <div>
        <SectionTitle title={<span className="flex items-center gap-2"><History size={18} className="text-gold-300" />{t('cases.openingHistory')}</span>} />
        {history.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 px-5 py-8 text-center text-sm text-slate-400">{t('cases.noHistory')}</div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {history.map((h) => (
              <div key={h.id} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5">
                <div className="h-11 w-20 shrink-0"><ItemArt item={h.item} className="h-full w-full" /></div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-white">{h.item.name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                    <span>{t(`case.${h.caseSlug}.name` as any)}</span><span>·</span><span>{fmtDateTime(h.createdAt, lang)}</span>
                  </div>
                </div>
                <div className="text-right">
                  <RarityBadge rarity={h.item.rarity} />
                  <div className="mt-1 font-tech text-xs font-bold text-slate-300">{num(h.item.baseValue)} CR</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reveal modal */}
      <Modal open={phase === 'reveal' && !!result} onClose={closeReveal} size="lg">
        {result && (
          <div className="relative text-center">
            <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-56 w-56 rounded-full opacity-40 blur-3xl" style={{ background: glow }} />
            {rank >= 5 && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {Array.from({ length: 30 }).map((_, i) => (
                  <span key={i} className="confetti" style={{
                    left: `${Math.random() * 100}%`, top: '30%', background: [glow, '#f7cf4d', '#fff'][i % 3],
                    animationDelay: `${Math.random() * 0.5}s`,
                    ['--dx' as any]: `${(Math.random() - 0.5) * 360}px`, ['--dy' as any]: `${140 + Math.random() * 260}px`, ['--rot' as any]: `${Math.random() * 720 - 360}deg`,
                  }} />
                ))}
              </div>
            )}
            <div className="relative">
              <span className="chip mb-2 border-white/15 bg-black/40 font-display text-[11px] font-bold uppercase tracking-[0.22em]" style={{ color: glow }}>{t('cases.youWon')}</span>
              <div className="relative mx-auto max-w-md">
                <ItemViewer item={result.item} quality={quality} height={230} modelUrl={result.item.modelUrl} />
              </div>
              <div className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{splitName(result.item.name)[0]}</div>
              <h3 className="font-display text-2xl font-black leading-tight" style={{ color: result.item.color }}>{splitName(result.item.name)[1] || result.item.name}</h3>
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                <RarityBadge rarity={result.item.rarity} />
                <span className="chip">{t(`condition.${result.item.quality === 'Factory New' ? 'fn' : result.item.quality === 'Minimal Wear' ? 'mw' : result.item.quality === 'Field-Tested' ? 'ft' : result.item.quality === 'Well-Worn' ? 'ww' : 'bs'}` as any)}</span>
                <span className="chip border-gold-400/30 text-gold-200"><Coins size={12} />{num(result.item.baseValue)} CR</span>
              </div>

              <div className="mt-5 grid gap-2 sm:grid-cols-2">
                <Button variant="gold" onClick={closeReveal} className="sm:col-span-2" icon={<Boxes size={17} />}>{t('cases.keepItem')}</Button>
                <Button variant="outline" loading={busy === 'bot'} disabled={sold} onClick={sellToBot} icon={<Store size={16} />}>
                  {t('cases.sellToBot')} · {num(Math.round(result.item.baseValue * 0.5))}+
                </Button>
                <Button variant="outline" disabled={sold} onClick={() => { setListPrice(String(result.item.baseValue)); setListError(''); setListOpen(true); }} icon={<ShoppingCart size={16} />}>{t('cases.listOnMarket')}</Button>
                <Button variant="subtle" className="sm:col-span-2" disabled={opening} loading={opening} onClick={openAgain} icon={<Sparkles size={16} />}>
                  {t('cases.openAgain')} · {num(c.price)} CR
                </Button>
              </div>
              {sold && <p className="mt-3 text-xs font-semibold text-emerald-300">{t('inventory.listDone')}</p>}
            </div>
          </div>
        )}
      </Modal>

      {/* List on market modal */}
      <Modal open={listOpen} onClose={() => setListOpen(false)} title={t('inventory.listTitle')} size="sm"
        footer={(
          <>
            <Button variant="ghost" onClick={() => setListOpen(false)}>{t('common.cancel')}</Button>
            <Button variant="gold" loading={busy === 'list'} onClick={submitListing}>{t('inventory.listSubmit')}</Button>
          </>
        )}>
        {result && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <div className="h-12 w-20 shrink-0"><ItemArt item={result.item} className="h-full w-full" /></div>
              <div className="min-w-0"><div className="truncate text-sm font-bold text-white">{result.item.name}</div><RarityBadge rarity={result.item.rarity} /></div>
            </div>
            <Field label={t('inventory.listPrice')} hint={t('inventory.listHint', { min: num(Math.max(5, Math.round(result.item.baseValue * 0.3))), max: num(Math.round(result.item.baseValue * 5)) })} error={listError}>
              <input className="input font-tech text-lg font-bold" type="number" min={1} value={listPrice} onChange={(e) => setListPrice(e.target.value)} />
            </Field>
          </div>
        )}
      </Modal>

      {/* Not enough credits */}
      <Modal open={insufficient} onClose={() => setInsufficient(false)} title={t('cases.insufficientTitle')} size="sm"
        footer={(
          <>
            <Button variant="ghost" onClick={() => setInsufficient(false)}>{t('common.close')}</Button>
            <Link to="/dashboard"><Button variant="gold">{t('dashboard.claimDaily')}</Button></Link>
          </>
        )}>
        <p className="text-sm leading-relaxed text-slate-300">{t('cases.insufficientText')}</p>
      </Modal>
    </div>
  );
}

