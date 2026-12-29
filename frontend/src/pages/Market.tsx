import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Coins, History, Radio, Search, ShoppingCart, Tag, TrendingUp, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { del, get, post, qs } from '../lib/api';
import { useErr } from '../lib/useError';
import { fmtDateTime, num, timeAgo } from '../lib/format';
import { CATEGORIES, RARITIES, RARITY_HEX } from '../lib/constants';
import { sfx } from '../lib/sound';
import { onEvent } from '../lib/realtime';
import type { Listing } from '../types';
import { Avatar, Button, ConfirmDialog, EmptyState, ErrorBox, Modal, PageHeader, Pagination, RarityBadge, Skeleton, Tabs } from '../components/ui';
import { ItemArt } from '../components/ItemIcon';
import { splitName } from '../components/ItemCard';

interface Stats { activeListings: number; minPrice: number; maxPrice: number; sold24h: number }
interface Mine { active: Listing[]; history: Listing[]; purchases: { id: number; type: string; amount: number; meta: any; createdAt: number }[] }

const LIMIT = 24;

export function MarketPage() {
  const { t, lang } = useT();
  const errText = useErr();
  const user = useApp((s) => s.user)!;
  const setCredits = useApp((s) => s.setCredits);
  const toast = useApp((s) => s.toast);
  const [tab, setTab] = useState<'browse' | 'mine'>('browse');
  const [listings, setListings] = useState<Listing[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [mine, setMine] = useState<Mine | null>(null);
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [category, setCategory] = useState('');
  const [rarity, setRarity] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [buying, setBuying] = useState<Listing | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState<Listing | null>(null);
  const reloadTimer = useRef<number | null>(null);

  useEffect(() => { const id = window.setTimeout(() => { setDebouncedQ(q); setPage(1); }, 300); return () => window.clearTimeout(id); }, [q]);

  const load = useCallback(async (silent = false) => {
    if (!silent) { setLoading(true); setError(''); }
    try {
      if (tab === 'browse') {
        const [res, st] = await Promise.all([
          get<{ items: Listing[]; total: number }>(`/api/market/listings${qs({ q: debouncedQ, category, rarity, sort, page, limit: LIMIT })}`),
          get<Stats>('/api/market/stats'),
        ]);
        setListings(res.items); setTotal(res.total); setStats(st);
      } else {
        setMine(await get<Mine>('/api/market/mine'));
      }
    } catch (e) { if (!silent) setError(errText(e)); } finally { if (!silent) setLoading(false); }
  }, [tab, debouncedQ, category, rarity, sort, page, errText]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const unsub = onEvent((e) => {
      if (!['market:new', 'market:removed', 'market:sold'].includes(e.type)) return;
      if (reloadTimer.current) window.clearTimeout(reloadTimer.current);
      reloadTimer.current = window.setTimeout(() => load(true), 400);
    });
    return () => { unsub(); if (reloadTimer.current) window.clearTimeout(reloadTimer.current); };
  }, [load]);

  async function buy() {
    if (!buying || busy) return;
    setBusy(true);
    try {
      const res = await post<{ balance: number; itemName: string }>(`/api/market/listings/${buying.id}/buy`);
      setCredits(res.balance);
      sfx.coin();
      toast(t('market.buyDone'), 'gold');
      setBuying(null);
      load(true);
    } catch (e) { toast(errText(e), 'error'); sfx.error(); setBuying(null); load(true); } finally { setBusy(false); }
  }

  async function cancelListing() {
    if (!cancelling || busy) return;
    setBusy(true);
    try {
      await del(`/api/market/listings/${cancelling.id}`);
      toast(t('admin.listingCancelled'), 'success');
      setCancelling(null);
      load(true);
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(false); }
  }

  return (
    <div>
      <PageHeader title={t('market.title')} subtitle={t('market.subtitle')} icon={<ShoppingCart size={20} />}
        action={(
          <div className="flex flex-wrap gap-2">
            <span className="chip border-emerald-400/30 text-emerald-300"><Radio size={12} className="animate-pulse" />{t('market.live')}</span>
            <span className="chip border-gold-400/25 text-gold-200"><Coins size={13} />{num(user.credits)} CR</span>
          </div>
        )} />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onChange={(v) => setTab(v)} tabs={[
          { value: 'browse', label: t('nav.market') },
          { value: 'mine', label: t('market.myListings'), count: mine?.active.length },
        ]} />
        {tab === 'browse' && stats && (
          <div className="flex flex-wrap gap-2">
            <span className="chip"><Tag size={12} className="text-gold-300" />{t('market.statsActive')}: <b className="text-white">{num(stats.activeListings)}</b></span>
            <span className="chip"><TrendingUp size={12} className="text-emerald-300" />{t('market.statsSold24h')}: <b className="text-white">{num(stats.sold24h)}</b></span>
            <span className="chip">{t('market.statsMin')}: <b className="text-white">{num(stats.minPrice)}</b></span>
            <span className="chip">{t('market.statsMax')}: <b className="text-white">{num(stats.maxPrice)}</b></span>
          </div>
        )}
      </div>

      {tab === 'browse' && (
        <>
          <div className="panel mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input className="input pl-9" placeholder={t('market.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className="input" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
              <option value="">{t('common.all')} — {t('item.category')}</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{t(`category.${c}` as any)}</option>)}
            </select>
            <select className="input" value={rarity} onChange={(e) => { setRarity(e.target.value); setPage(1); }}>
              <option value="">{t('common.all')} — {t('item.rarity')}</option>
              {RARITIES.map((r) => <option key={r} value={r}>{t(`rarity.${r}` as any)}</option>)}
            </select>
            <select className="input" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>
              <option value="newest">{t('market.sortNewest')}</option>
              <option value="price_asc">{t('market.sortPriceAsc')}</option>
              <option value="price_desc">{t('market.sortPriceDesc')}</option>
              <option value="value_desc">{t('market.sortRarity')}</option>
            </select>
          </div>

          {error && <ErrorBox text={error} onRetry={() => load()} />}
          {loading && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-64" />)}</div>}
          {!loading && !error && listings.length === 0 && (
            <EmptyState icon={<ShoppingCart size={26} />} title={t('market.empty')} text={t('market.emptyHint')}
              action={<Link to="/inventory"><Button variant="gold">{t('nav.inventory')}</Button></Link>} />
          )}
          {!loading && !error && listings.length > 0 && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {listings.map((l) => <ListingCard key={l.id} l={l} lang={lang} credits={user.credits} onBuy={() => setBuying(l)} />)}
              </div>
              <Pagination page={page} limit={LIMIT} total={total} onPage={setPage} />
            </>
          )}
        </>
      )}

      {tab === 'mine' && (
        <div className="space-y-6">
          {!mine ? <Skeleton className="h-64" /> : (
            <>
              <section>
                <h2 className="mb-3 font-display text-lg font-bold text-white">{t('market.myListings')} <span className="text-sm text-slate-500">({mine.active.length})</span></h2>
                {mine.active.length === 0 ? <EmptyState icon={<Tag size={24} />} title={t('market.noMyListings')} text={t('inventory.emptyHint')}
                  action={<Link to="/inventory"><Button variant="gold" size="sm">{t('nav.inventory')}</Button></Link>} /> : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {mine.active.map((l) => (
                      <ListingCard key={l.id} l={l} lang={lang} credits={user.credits} onCancel={() => setCancelling(l)} />
                    ))}
                  </div>
                )}
              </section>

              <div className="grid gap-4 lg:grid-cols-2">
                <section className="panel p-5">
                  <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white"><History size={17} className="text-gold-300" />{t('market.history')}</h2>
                  {mine.history.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-slate-400">{t('market.noSales')}</p> : (
                    <ul className="space-y-2">
                      {mine.history.map((h) => (
                        <li key={h.id} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                          <div className="h-10 w-16 shrink-0"><ItemArt item={h.item} className="h-full w-full" /></div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-bold text-white">{h.item.name}</div>
                            <div className="text-[11px] text-slate-400">{h.soldAt ? fmtDateTime(h.soldAt, lang) : ''}{h.buyer ? ` · ${t('market.soldTo', { buyer: h.buyer })}` : ''}</div>
                          </div>
                          <div className="text-right">
                            <div className="font-tech text-sm font-bold text-gold-200">{num(h.price)} CR</div>
                            <span className={clsx('text-[10px] font-bold uppercase', h.status === 'sold' ? 'text-emerald-400' : 'text-slate-500')}>{h.status === 'sold' ? t('admin.statusSold') : t('admin.statusCancelled')}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="panel p-5">
                  <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white"><ShoppingCart size={17} className="text-gold-300" />{t('market.purchases')}</h2>
                  {mine.purchases.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-slate-400">{t('market.noPurchases')}</p> : (
                    <ul className="space-y-2">
                      {mine.purchases.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-bold text-white">{p.meta.itemName || '—'}</div>
                            <div className="flex items-center gap-1 text-[11px] text-slate-400"><Clock size={11} />{fmtDateTime(p.createdAt, lang)} · {p.type === 'bot_purchase' ? t('nav.bot') : t('nav.market')}</div>
                          </div>
                          <span className="font-tech text-sm font-bold text-red-300">-{num(p.amount)} CR</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </>
          )}
        </div>
      )}

      <ConfirmDialog open={!!buying} title={t('market.buyTitle')} loading={busy}
        text={buying ? t('market.buyText', { item: buying.item.name, price: num(buying.price) }) : ''}
        confirmLabel={t('market.buy')} onConfirm={buy} onCancel={() => setBuying(null)} />
      <ConfirmDialog open={!!cancelling} title={t('inventory.cancelListing')} danger loading={busy}
        text={cancelling ? `${cancelling.item.name} · ${num(cancelling.price)} CR` : ''}
        confirmLabel={t('common.confirm')} onConfirm={cancelListing} onCancel={() => setCancelling(null)} />
    </div>
  );
}

function ListingCard({ l, lang, credits, onBuy, onCancel }: { l: Listing; lang: any; credits: number; onBuy?: () => void; onCancel?: () => void }) {
  const { t } = useT();
  const it = l.item;
  const color = RARITY_HEX[it.rarity];
  const [weapon, skin] = splitName(it.name);
  const affordable = credits >= l.price;
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/[0.07] transition-all duration-200 hover:-translate-y-0.5 hover:border-gold-400/35"
      style={{ background: `linear-gradient(180deg, ${color}1a 0%, rgba(11,13,19,0.95) 50%, rgba(8,10,14,0.98) 100%)`, boxShadow: `0 16px 40px -26px ${color}` }}>
      <div className="relative flex items-center justify-center px-4 pb-2 pt-5">
        <div className="pointer-events-none absolute inset-x-8 top-5 h-16 rounded-full opacity-35 blur-2xl transition-opacity group-hover:opacity-60" style={{ background: it.color }} />
        <ItemArt item={it} className="relative max-h-[92px] w-full drop-shadow-[0_10px_18px_rgba(0,0,0,0.55)]" />
      </div>
      <div className="flex flex-1 flex-col px-4 pb-4">
        <div className="truncate text-[11px] font-medium uppercase tracking-wider text-slate-400">{weapon}</div>
        <div className="truncate font-tech text-base font-bold leading-tight" style={{ color: it.color }} title={it.name}>{skin || weapon}</div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <RarityBadge rarity={it.rarity} />
          <span className="chip px-1.5 py-0.5 text-[10px]">{t(`condition.${it.quality === 'Factory New' ? 'fn' : it.quality === 'Minimal Wear' ? 'mw' : it.quality === 'Field-Tested' ? 'ft' : it.quality === 'Well-Worn' ? 'ww' : 'bs'}` as any)}</span>
        </div>
        <div className="mt-3 flex items-end justify-between gap-2 border-t border-white/[0.07] pt-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{t('common.price')}</div>
            <div className="font-tech text-xl font-black text-gold-200">{num(l.price)} <span className="text-[10px] text-gold-300/60">CR</span></div>
          </div>
          {onBuy && (
            l.mine ? <span className="chip border-sky-400/30 text-sky-300">{t('market.myListings')}</span>
              : <Button variant="gold" size="sm" disabled={!affordable} onClick={onBuy} icon={<ShoppingCart size={14} />}>{t('market.buy')}</Button>
          )}
          {onCancel && <Button variant="danger" size="sm" onClick={onCancel} icon={<Trash2 size={14} />}>{t('inventory.cancelListing')}</Button>}
        </div>
        <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
          {l.seller && !l.mine && l.seller.id ? (
            <Link to={`/profile/${l.seller.id}`} className="flex min-w-0 items-center gap-1.5 hover:text-gold-300">
              <Avatar username={l.seller.username} avatar={l.seller.avatar} avatarBg={l.seller.avatarBg} size={20} online={l.seller.online} />
              <span className="truncate">{l.seller.username}</span>
            </Link>
          ) : <span className="flex items-center gap-1.5"><span className="text-slate-400">{t('market.seller')}:</span>{l.seller?.username || '—'}</span>}
          <span className="shrink-0">{timeAgo(l.createdAt, lang)}</span>
        </div>
      </div>
      <div className="rarity-bar" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />
    </div>
  );
}
