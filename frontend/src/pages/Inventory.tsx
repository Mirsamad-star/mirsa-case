import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Coins, History, Lock, Package, Search, ShoppingCart, Star, Store, Tag } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { ApiError, del, get, post, qs } from '../lib/api';
import { useErr } from '../lib/useError';
import { fmtDateTime, num, timeAgo } from '../lib/format';
import { CATEGORIES, RARITIES, RARITY_HEX } from '../lib/constants';
import { sfx } from '../lib/sound';
import type { InventoryItem, Item } from '../types';
import { Button, ConfirmDialog, EmptyState, ErrorBox, Field, Modal, PageHeader, Pagination, RarityBadge, SectionTitle, Skeleton } from '../components/ui';
import { ItemCard, FavStar, splitName } from '../components/ItemCard';
import { ItemViewer } from '../components/three/Viewers';

interface InvDetail {
  record: InventoryItem;
  botOffer: number;
  activeListing: { id: number; price: number; createdAt: number } | null;
  activeTrade: { id: number; status: string } | null;
  history: { type: string; at: number; source?: string; ref?: string; price?: number; caseSlug?: string; tradeId?: number }[];
}

const LIMIT = 24;

export function InventoryPage() {
  const { t, lang } = useT();
  const errText = useErr();
  const user = useApp((s) => s.user)!;
  const setCredits = useApp((s) => s.setCredits);
  const toast = useApp((s) => s.toast);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState({ count: 0, value: 0 });
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [category, setCategory] = useState('');
  const [rarity, setRarity] = useState('');
  const [sort, setSort] = useState('newest');
  const [favOnly, setFavOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [detail, setDetail] = useState<InvDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmSell, setConfirmSell] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [listPrice, setListPrice] = useState('');
  const [listError, setListError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => { const id = window.setTimeout(() => { setDebouncedQ(q); setPage(1); }, 300); return () => window.clearTimeout(id); }, [q]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await get<{ items: InventoryItem[]; total: number; summary: { count: number; value: number } }>(
        `/api/inventory${qs({ q: debouncedQ, category, rarity, sort, favorite: favOnly ? 1 : '', page, limit: LIMIT })}`,
      );
      setItems(res.items);
      setTotal(res.total);
      setSummary(res.summary);
    } catch (e) { setError(errText(e)); } finally { setLoading(false); }
  }, [debouncedQ, category, rarity, sort, favOnly, page, errText]);

  useEffect(() => { load(); }, [load]);

  const loadDetail = useCallback(async (id: number) => {
    setDetailLoading(true);
    try {
      const res = await get<InvDetail>(`/api/inventory/${id}`);
      setDetail(res);
      setListError('');
      setListPrice(String(res.record.item.baseValue));
    } catch (e) { toast(errText(e), 'error'); setSelected(null); } finally { setDetailLoading(false); }
  }, [errText, toast]);

  useEffect(() => { if (selected) { setDetail(null); loadDetail(selected); } }, [selected, loadDetail]);

  async function toggleFavorite(inv: InventoryItem) {
    try {
      const res = await post<{ favorite: boolean }>(`/api/inventory/${inv.id}/favorite`);
      setItems((list) => list.map((x) => (x.id === inv.id ? { ...x, favorite: res.favorite } : x)));
      if (detail?.record.id === inv.id) setDetail({ ...detail, record: { ...detail.record, favorite: res.favorite } });
    } catch (e) { toast(errText(e), 'error'); }
  }

  async function sellToBot() {
    if (!detail || busy) return;
    setBusy('sell');
    try {
      const res = await post<{ amount: number; balance: number }>('/api/bot/sell', { inventoryId: detail.record.id });
      setCredits(res.balance);
      sfx.coin();
      toast(t('inventory.sellDone', { amount: num(res.amount) }), 'gold');
      setConfirmSell(false);
      setSelected(null);
      load();
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }

  async function submitListing() {
    if (!detail) return;
    const price = Math.round(Number(listPrice));
    setListError('');
    if (!Number.isFinite(price) || price < 1) { setListError(t('errors.VALIDATION')); return; }
    setBusy('list');
    try {
      await post('/api/market/list', { inventoryId: detail.record.id, price });
      toast(t('inventory.listDone'), 'success');
      setListOpen(false);
      setSelected(null);
      load();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'PRICE_OUT_OF_RANGE') setListError(`${t('errors.PRICE_OUT_OF_RANGE')} (${num(e.data?.min || 0)} — ${num(e.data?.max || 0)} CR)`);
      else setListError(errText(e));
    } finally { setBusy(''); }
  }

  async function cancelListing() {
    if (!detail?.activeListing || busy) return;
    setBusy('cancel');
    try {
      await del(`/api/market/listings/${detail.activeListing.id}`);
      toast(t('admin.listingCancelled'), 'success');
      setSelected(null);
      load();
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }

  const quality = user.quality || 'high';

  return (
    <div>
      <PageHeader title={t('inventory.title')} subtitle={t('inventory.subtitle')} icon={<Package size={20} />}
        action={(
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip"><Package size={13} className="text-gold-300" />{t('inventory.count', { n: num(summary.count) })}</span>
            <span className="chip border-gold-400/25 text-gold-200"><Coins size={13} />{t('inventory.totalValue', { value: num(summary.value) })}</span>
          </div>
        )} />

      {/* Filters */}
      <div className="panel mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input className="input pl-9" placeholder={t('inventory.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} />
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
          <option value="newest">{t('inventory.sortNewest')}</option>
          <option value="oldest">{t('inventory.sortOldest')}</option>
          <option value="rarity_desc">{t('inventory.sortRarityDesc')}</option>
          <option value="rarity_asc">{t('inventory.sortRarityAsc')}</option>
          <option value="value_desc">{t('inventory.sortValueDesc')}</option>
          <option value="value_asc">{t('inventory.sortValueAsc')}</option>
          <option value="name_asc">{t('inventory.sortName')}</option>
        </select>
        <button onClick={() => { setFavOnly((v) => !v); setPage(1); }}
          className={clsx('flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold transition', favOnly ? 'border-gold-400/50 bg-gold-400/15 text-gold-300' : 'border-white/10 bg-white/[0.03] text-slate-300 hover:text-white')}>
          <Star size={15} fill={favOnly ? 'currentColor' : 'none'} /><span className="lg:hidden xl:inline">{t('inventory.favoritesOnly')}</span>
        </button>
      </div>

      {error && <ErrorBox text={error} onRetry={load} />}
      {loading && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">{Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="h-52" />)}</div>}
      {!loading && !error && items.length === 0 && (
        <EmptyState icon={<Package size={26} />} title={t('inventory.empty')} text={summary.count === 0 ? t('inventory.emptyHint') : t('inventory.noHistory')}
          action={<Link to="/cases"><Button variant="gold">{t('dashboard.quickOpen')}</Button></Link>} />
      )}
      {!loading && !error && items.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
            {items.map((inv) => (
              <ItemCard key={inv.id} item={inv.item} onClick={() => setSelected(inv.id)} compact
                dimmed={inv.locked}
                topLeft={inv.listed ? <span className="chip border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-[9px] text-sky-200"><Tag size={10} />{t('inventory.listed')}</span> : inv.locked ? <span className="chip border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[9px] text-amber-200"><Lock size={10} /></span> : undefined}
                topRight={<FavStar active={inv.favorite} onClick={() => toggleFavorite(inv)} />}
                footer={(
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span className="truncate">{timeAgo(inv.createdAt, lang)}</span>
                    <span className="truncate">{t(`inventory.source.${inv.acquiredFrom}` as any)}</span>
                  </div>
                )} />
            ))}
          </div>
          <Pagination page={page} limit={LIMIT} total={total} onPage={setPage} />
        </>
      )}

      {/* Detail modal */}
      <Modal open={selected !== null} onClose={() => setSelected(null)} size="lg" title={detail ? splitName(detail.record.item.name)[0] : t('inventory.details')}>
        {detailLoading || !detail ? <div className="flex justify-center py-10"><div className="h-8 w-8 animate-spin rounded-full border-2 border-gold-400 border-t-transparent" /></div> : (
          <InventoryDetail
            detail={detail}
            quality={quality}
            busy={busy}
            onToggleFavorite={() => toggleFavorite(detail.record)}
            onSell={() => setConfirmSell(true)}
            onList={() => { setListPrice(String(detail.record.item.baseValue)); setListError(''); setListOpen(true); }}
            onCancelListing={cancelListing}
            onClose={() => setSelected(null)}
          />
        )}
      </Modal>

      <ConfirmDialog open={confirmSell} title={t('inventory.sellTitle')} danger
        text={detail ? t('inventory.sellText', { name: detail.record.item.name, price: num(detail.botOffer) }) : ''}
        confirmLabel={t('bot.sell')} loading={busy === 'sell'} onConfirm={sellToBot} onCancel={() => setConfirmSell(false)} />

      <Modal open={listOpen} onClose={() => setListOpen(false)} title={t('inventory.listTitle')} size="sm"
        footer={(
          <>
            <Button variant="ghost" onClick={() => setListOpen(false)}>{t('common.cancel')}</Button>
            <Button variant="gold" loading={busy === 'list'} onClick={submitListing}>{t('inventory.listSubmit')}</Button>
          </>
        )}>
        {detail && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <div className="min-w-0"><div className="truncate text-sm font-bold text-white">{detail.record.item.name}</div><RarityBadge rarity={detail.record.item.rarity} /></div>
            </div>
            <Field label={t('inventory.listPrice')} error={listError}
              hint={t('inventory.listHint', { min: num(Math.max(5, Math.round(detail.record.item.baseValue * 0.3))), max: num(Math.round(detail.record.item.baseValue * 5)) })}>
              <input className="input font-tech text-lg font-bold" type="number" min={1} value={listPrice} onChange={(e) => setListPrice(e.target.value)} />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

function InventoryDetail({ detail, quality, busy, onToggleFavorite, onSell, onList, onCancelListing, onClose }: {
  detail: InvDetail; quality: 'low' | 'medium' | 'high'; busy: string;
  onToggleFavorite: () => void; onSell: () => void; onList: () => void; onCancelListing: () => void; onClose: () => void;
}) {
  const { t, lang } = useT();
  const it: Item = detail.record.item;
  const color = RARITY_HEX[it.rarity];
  const [weapon, skin] = splitName(it.name);
  const events: { label: string; at: number }[] = detail.history.map((h) => {
    if (h.type === 'case_open') return { label: t('inventory.event.case_open', { case: h.caseSlug ? t(`case.${h.caseSlug}.name` as any) : '' }), at: h.at };
    if (h.type === 'listed') return { label: t('inventory.event.listed', { price: num(h.price || 0) }), at: h.at };
    if (h.type === 'sold_market') return { label: t('inventory.event.sold_market', { price: num(h.price || 0) }), at: h.at };
    if (h.type === 'sold_bot') return { label: t('inventory.event.sold_bot', { price: num(h.price || 0) }), at: h.at };
    if (h.type === 'traded') return { label: t('inventory.event.traded'), at: h.at };
    if (h.type === 'listing_cancelled') return { label: t('inventory.event.listing_cancelled'), at: h.at };
    return { label: t('inventory.event.acquired'), at: h.at };
  });

  return (
    <div className="grid gap-5 md:grid-cols-[1fr_1fr]">
      <div className="relative overflow-hidden rounded-2xl border" style={{ borderColor: `${color}40`, background: `radial-gradient(circle at 50% 40%, ${color}26, #080a0f 70%)` }}>
        <ItemViewer item={{ ...it }} quality={quality} height={250} modelUrl={it.modelUrl} />
        <div className="rarity-bar" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{weapon}</div>
        <h3 className="font-display text-xl font-black leading-tight" style={{ color: it.color }}>{skin || weapon}</h3>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <RarityBadge rarity={it.rarity} />
          <span className="chip">{t(`category.${it.category}` as any)}</span>
          <span className="chip">{t(`condition.${it.quality === 'Factory New' ? 'fn' : it.quality === 'Minimal Wear' ? 'mw' : it.quality === 'Field-Tested' ? 'ft' : it.quality === 'Well-Worn' ? 'ww' : 'bs'}` as any)}</span>
          <span className="chip border-gold-400/30 text-gold-200"><Coins size={12} />{num(it.baseValue)} CR</span>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">{t('item.desc', { name: it.name, rarity: t(`rarity.${it.rarity}` as any), category: t(`category.${it.category}` as any), collection: it.collection, condition: t(`condition.${it.quality === 'Factory New' ? 'fn' : it.quality === 'Minimal Wear' ? 'mw' : it.quality === 'Field-Tested' ? 'ft' : it.quality === 'Well-Worn' ? 'ww' : 'bs'}` as any) })}</p>

        {detail.activeListing && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5 text-sm text-sky-200">
            <span className="flex items-center gap-2"><Tag size={15} />{t('inventory.listedFor', { price: num(detail.activeListing.price) })}</span>
            <Button size="xs" variant="outline" loading={busy === 'cancel'} onClick={onCancelListing}>{t('inventory.cancelListing')}</Button>
          </div>
        )}
        {detail.activeTrade && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-200">
            <span className="flex items-center gap-2"><Lock size={15} />{t('inventory.lockedInTrade')}</span>
            <Link to={`/trades/${detail.activeTrade.id}`} onClick={onClose} className="text-xs font-bold underline">{t('trades.openRoom')}</Link>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="gold" size="sm" disabled={!!detail.activeTrade || !!detail.activeListing} loading={busy === 'sell'} onClick={onSell} icon={<Store size={15} />}>
            {t('cases.sellToBot')} · {num(detail.botOffer)} CR
          </Button>
          {!detail.activeListing && (
            <Button variant="outline" size="sm" disabled={!!detail.activeTrade} onClick={onList} icon={<ShoppingCart size={15} />}>{t('inventory.listTitle')}</Button>
          )}
          <Button variant="ghost" size="sm" onClick={onToggleFavorite} icon={<Star size={15} fill={detail.record.favorite ? 'currentColor' : 'none'} />}>
            {detail.record.favorite ? t('inventory.unfavorite') : t('inventory.favorite')}
          </Button>
        </div>

        <div className="mt-5">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400"><History size={14} className="text-gold-300" />{t('inventory.history')}</p>
          {events.length === 0 ? <p className="text-xs text-slate-500">{t('inventory.noHistory')}</p> : (
            <ul className="space-y-1.5">
              {events.map((e, i) => (
                <li key={i} className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-xs text-slate-300">
                  <span className="flex items-center gap-2"><Clock size={12} className="text-slate-500" />{e.label}</span>
                  <span className="shrink-0 text-[10px] text-slate-500">{fmtDateTime(e.at, lang)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

void SectionTitle;
