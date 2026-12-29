import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Coins, History, Search, Store, Wallet } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { get, post, qs } from '../lib/api';
import { useErr } from '../lib/useError';
import { fmtDateTime, num } from '../lib/format';
import { CATEGORIES, RARITIES, RARITY_HEX } from '../lib/constants';
import { sfx } from '../lib/sound';
import { onEvent } from '../lib/realtime';
import type { InventoryItem, Item, Rarity } from '../types';
import { Button, ConfirmDialog, EmptyState, ErrorBox, Modal, PageHeader, Pagination, RarityBadge, Skeleton, Tabs } from '../components/ui';
import { ItemCard, splitName } from '../components/ItemCard';
import { ItemArt } from '../components/ItemIcon';

interface BotInfo { multipliers: Record<Rarity, number>; markup: number; stockCount: number }
interface StockRow { stockId: number; price: number; createdAt: number; item: Item }
interface HistoryRow { id: number; type: string; amount: number; meta: any; createdAt: number }

const LIMIT = 24;

export function BotPage() {
  const { t, lang } = useT();
  const errText = useErr();
  const user = useApp((s) => s.user)!;
  const setCredits = useApp((s) => s.setCredits);
  const toast = useApp((s) => s.toast);
  const [tab, setTab] = useState<'sell' | 'stock' | 'history'>('sell');
  const [info, setInfo] = useState<BotInfo | null>(null);
  const [inv, setInv] = useState<InventoryItem[]>([]);
  const [stock, setStock] = useState<StockRow[]>([]);
  const [stockTotal, setStockTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('');
  const [rarity, setRarity] = useState('');
  const [sort, setSort] = useState('newest');
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sellTarget, setSellTarget] = useState<InventoryItem | null>(null);
  const [buyTarget, setBuyTarget] = useState<StockRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const loadInfo = useCallback(() => get<BotInfo>('/api/bot/info').then(setInfo).catch(() => {}), []);

  const loadSell = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await get<{ items: InventoryItem[] }>(`/api/inventory${qs({ limit: 100, sort: 'value_desc', q })}`);
      setInv(res.items.filter((i) => !i.locked && !i.listed));
    } catch (e) { setError(errText(e)); } finally { setLoading(false); }
  }, [errText, q]);

  const loadStock = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await get<{ items: StockRow[]; total: number }>(`/api/bot/stock${qs({ category, rarity, sort, page, limit: LIMIT })}`);
      setStock(res.items); setStockTotal(res.total);
    } catch (e) { setError(errText(e)); } finally { setLoading(false); }
  }, [category, rarity, sort, page, errText]);

  const loadHistory = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await get<{ items: HistoryRow[] }>('/api/bot/history');
      setHistory(res.items);
    } catch (e) { setError(errText(e)); } finally { setLoading(false); }
  }, [errText]);

  useEffect(() => { loadInfo(); }, [loadInfo]);
  useEffect(() => {
    if (tab === 'sell') loadSell();
    else if (tab === 'stock') loadStock();
    else loadHistory();
  }, [tab, loadSell, loadStock, loadHistory]);

  useEffect(() => onEvent((e) => {
    if (e.type !== 'bot:stock' && e.type !== 'trade:update' && e.type !== 'market:sold') return;
    loadInfo();
    if (tab === 'stock') loadStock();
    if (tab === 'sell') loadSell();
  }), [tab, loadInfo, loadStock, loadSell]);

  const offerFor = (item: Item) => Math.max(1, Math.round(item.baseValue * (info?.multipliers?.[item.rarity] ?? 0.5)));

  async function sell() {
    if (!sellTarget || busy) return;
    setBusy(true);
    try {
      const res = await post<{ amount: number; balance: number }>('/api/bot/sell', { inventoryId: sellTarget.id });
      setCredits(res.balance);
      toast(t('bot.sellDone', { amount: num(res.amount) }), 'gold');
      sfx.coin();
      setSellTarget(null);
      loadSell(); loadInfo();
    } catch (e) { toast(errText(e), 'error'); sfx.error(); setSellTarget(null); loadSell(); } finally { setBusy(false); }
  }

  async function buyStock() {
    if (!buyTarget || busy) return;
    setBusy(true);
    try {
      const res = await post<{ balance: number; inventoryId: number }>(`/api/bot/stock/${buyTarget.stockId}/buy`);
      setCredits(res.balance);
      toast(t('bot.buyDone'), 'success');
      sfx.coin();
      setBuyTarget(null);
      loadStock(); loadInfo();
    } catch (e) { toast(errText(e), 'error'); sfx.error(); setBuyTarget(null); loadStock(); } finally { setBusy(false); }
  }

  return (
    <div>
      <PageHeader title={t('bot.title')} subtitle={t('bot.subtitle')} icon={<Store size={20} />}
        action={<span className="chip border-gold-400/25 text-gold-200"><Coins size={13} />{num(user.credits)} CR</span>} />

      <Tabs className="mb-5" value={tab} onChange={(v) => setTab(v)} tabs={[
        { value: 'sell', label: t('bot.sellTab') },
        { value: 'stock', label: t('bot.buyTab'), count: info?.stockCount },
        { value: 'history', label: t('bot.historyTitle') },
      ]} />

      {info && (
        <div className="panel mb-5 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-2xl text-sm text-slate-300">{t('bot.intro')}</p>
            <span className="chip border-emerald-400/25 text-emerald-300"><Wallet size={13} />{t('bot.rates')}</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {RARITIES.map((r) => (
              <div key={r} className="rounded-xl border px-3 py-2.5" style={{ borderColor: `${RARITY_HEX[r]}38`, background: `${RARITY_HEX[r]}0f` }}>
                <div className="text-[10px] font-bold uppercase tracking-wide" style={{ color: RARITY_HEX[r] }}>{t(`rarity.${r}` as any)}</div>
                <div className="mt-0.5 font-tech text-lg font-black text-white">{Math.round((info.multipliers[r] ?? 0) * 100)}%</div>
                <div className="text-[10px] text-slate-500">{t('bot.rate', { n: Math.round((info.multipliers[r] ?? 0) * 100) }).replace(/^.*?(\d+%).*$/, '$1')}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-slate-500">{t('bot.markupNote', { n: Math.round((info.markup - 1) * 100) })}</p>
        </div>
      )}

      {tab === 'sell' && (
        <>
          <div className="panel mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="relative w-full max-w-sm">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input className="input pl-9" placeholder={t('trades.searchItems')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <span className="text-xs text-slate-400">{t('bot.selectItem')}</span>
          </div>
          {error && <ErrorBox text={error} onRetry={loadSell} />}
          {loading && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">{Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="h-56" />)}</div>}
          {!loading && !error && inv.length === 0 && (
            <EmptyState icon={<Store size={26} />} title={t('bot.noEligible')} action={<Link to="/cases"><Button variant="gold">{t('dashboard.quickOpen')}</Button></Link>} />
          )}
          {!loading && !error && inv.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
              {inv.map((i) => (
                <ItemCard key={i.id} item={i.item} compact
                  footer={(
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-tech text-xs font-bold text-emerald-300">+{num(offerFor(i.item))} CR</span>
                      <Button size="xs" variant="gold" onClick={() => setSellTarget(i)}>{t('bot.sell')}</Button>
                    </div>
                  )} />
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'stock' && (
        <>
          <div className="panel mb-4 grid gap-3 p-4 sm:grid-cols-3">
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
          {error && <ErrorBox text={error} onRetry={loadStock} />}
          {loading && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">{Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="h-56" />)}</div>}
          {!loading && !error && stock.length === 0 && (
            <EmptyState icon={<Store size={26} />} title={t('bot.stockEmpty')} />
          )}
          {!loading && !error && stock.length > 0 && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                {stock.map((s) => (
                  <ItemCard key={s.stockId} item={s.item} compact
                    footer={(
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-tech text-xs font-bold text-gold-200">{num(s.price)} CR</span>
                        <Button size="xs" variant="gold" disabled={user.credits < s.price} onClick={() => setBuyTarget(s)}>{t('bot.buy')}</Button>
                      </div>
                    )} />
                ))}
              </div>
              <Pagination page={page} limit={LIMIT} total={stockTotal} onPage={setPage} />
            </>
          )}
        </>
      )}

      {tab === 'history' && (
        <>
          {error && <ErrorBox text={error} onRetry={loadHistory} />}
          {loading ? <Skeleton className="h-56" /> : history.length === 0 ? (
            <EmptyState icon={<History size={26} />} title={t('bot.historyEmpty')} />
          ) : (
            <div className="panel overflow-hidden">
              <ul className="divide-y divide-white/[0.05]">
                {history.map((h) => {
                  const isSell = h.type === 'bot_sale';
                  return (
                    <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={clsx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', isSell ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300')}>
                          {isSell ? <ArrowUpRight size={17} /> : <ArrowDownRight size={17} />}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-white">{t(isSell ? 'bot.historySell' : 'bot.historyBuy', { item: h.meta.itemName || '—' })}</div>
                          <div className="text-[11px] text-slate-500">{fmtDateTime(h.createdAt, lang)}</div>
                        </div>
                      </div>
                      <span className={clsx('shrink-0 font-tech text-sm font-bold', isSell ? 'text-emerald-300' : 'text-red-300')}>{isSell ? '+' : '-'}{num(Math.abs(h.amount))} CR</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}

      <ConfirmDialog open={!!sellTarget} title={t('bot.sellTitle')} loading={busy}
        text={sellTarget ? t('inventory.sellText', { name: sellTarget.item.name, price: num(offerFor(sellTarget.item)) }) : ''}
        confirmLabel={t('bot.sell')} onConfirm={sell} onCancel={() => setSellTarget(null)} />
      <ConfirmDialog open={!!buyTarget} title={t('bot.buyTitle')} loading={busy}
        text={buyTarget ? t('bot.buyText', { item: buyTarget.item.name, price: num(buyTarget.price) }) : ''}
        confirmLabel={t('bot.buy')} onConfirm={buyStock} onCancel={() => setBuyTarget(null)} />
    </div>
  );
}

void Modal; void RarityBadge; void ItemArt; void splitName;
