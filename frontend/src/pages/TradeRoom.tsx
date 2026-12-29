import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowLeftRight, Check, CheckCircle2, Clock, Lock, Plus, Search, ShieldCheck, Timer, X } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { del, get, post } from '../lib/api';
import { useErr } from '../lib/useError';
import { fmtCountdown, fmtDateTime, num } from '../lib/format';
import { RARITY_HEX } from '../lib/constants';
import { onEvent } from '../lib/realtime';
import { sfx } from '../lib/sound';
import type { Item } from '../types';
import { Avatar, Button, ConfirmDialog, ErrorBox, Modal, PageHeader, Skeleton, StatusPill } from '../components/ui';
import { ItemArt } from '../components/ItemIcon';
import { TradeItemsPreview, statusTone, type TradeDetail, type TradeItem } from './Trades';

interface MyItem { inventoryId: number; item: Item }

export function TradeRoomPage() {
  const { id } = useParams();
  const tradeId = Number(id);
  const { t, lang } = useT();
  const errText = useErr();
  const user = useApp((s) => s.user)!;
  const toast = useApp((s) => s.toast);
  const navigate = useNavigate();
  const [trade, setTrade] = useState<TradeDetail | null>(null);
  const [myItems, setMyItems] = useState<MyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickQ, setPickQ] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [completedBanner, setCompletedBanner] = useState(false);
  const prevStatus = useRef<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await get<{ trade: TradeDetail; myItems?: MyItem[] }>(`/api/trades/${tradeId}`);
      setTrade(res.trade);
      if (res.trade.status === 'open' || res.trade.status === 'pending') {
        // Keep the picker list fresh while the trade is active.
        const all = await get<{ items: { id: number; item: Item }[] }>('/api/inventory?limit=100&sort=value_desc');
        setMyItems(all.items.map((i) => ({ inventoryId: i.id, item: i.item })));
      }
      if (prevStatus.current && prevStatus.current !== 'completed' && res.trade.status === 'completed') {
        setCompletedBanner(true); sfx.daily();
      }
      prevStatus.current = res.trade.status;
    } catch (e) { if (!silent) setError(errText(e)); } finally { if (!silent) setLoading(false); }
  }, [tradeId, errText]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => onEvent((e) => { if (e.type === 'trade:update' && (e.tradeId === tradeId || !e.tradeId)) load(true); }), [load, tradeId]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    // Periodic refresh catches auto-expired trades even if a socket event was missed.
    const poll = window.setInterval(() => load(true), 12000);
    return () => { window.clearInterval(timer); window.clearInterval(poll); };
  }, [load]);

  const mine = trade?.sender.id === user.id ? trade?.senderItems || [] : trade?.receiverItems || [];
  const theirs = trade?.sender.id === user.id ? trade?.receiverItems || [] : trade?.senderItems || [];
  const other = trade ? (trade.sender.id === user.id ? trade.receiver : trade.sender) : null;
  const remaining = trade?.expiresAt ? Math.max(0, trade.expiresAt - now) : 0;
  const isParticipant = !!trade && (trade.sender.id === user.id || trade.receiver.id === user.id);
  const isReceiver = trade?.receiver.id === user.id;

  const available = useMemo(() => {
    const inTrade = new Set(mine.map((m) => m.inventoryId));
    const term = pickQ.trim().toLowerCase();
    return myItems.filter((m) => !inTrade.has(m.inventoryId) && (!term || m.item.name.toLowerCase().includes(term)));
  }, [myItems, mine, pickQ]);

  const totalMine = mine.reduce((s, x) => s + x.item.baseValue, 0);
  const totalTheirs = theirs.reduce((s, x) => s + x.item.baseValue, 0);

  async function addItem(inventoryId: number) {
    if (busy) return;
    setBusy(`add-${inventoryId}`);
    try {
      const res = await post<{ trade: TradeDetail }>(`/api/trades/${tradeId}/items`, { inventoryId });
      setTrade(res.trade);
      setPickerOpen(false);
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }

  async function removeItem(tradeItemId: number) {
    if (busy) return;
    setBusy(`rm-${tradeItemId}`);
    try {
      const res = await del<{ trade: TradeDetail }>(`/api/trades/${tradeId}/items/${tradeItemId}`);
      setTrade(res.trade);
    } catch (e) { toast(errText(e), 'error'); load(true); } finally { setBusy(''); }
  }

  async function confirmTrade() {
    if (busy) return;
    setBusy('confirm');
    try {
      const res = await post<{ trade: TradeDetail }>(`/api/trades/${tradeId}/confirm`);
      setTrade(res.trade);
      sfx.coin();
    } catch (e) { toast(errText(e), 'error'); load(true); } finally { setBusy(''); }
  }

  async function acceptTrade() {
    setBusy('accept');
    try { const res = await post<{ trade: TradeDetail }>(`/api/trades/${tradeId}/accept`); setTrade(res.trade); load(true); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function declineTrade() {
    setBusy('decline');
    try { await post(`/api/trades/${tradeId}/decline`); toast(t('trades.status.declined'), 'success'); navigate('/trades'); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function cancelTrade() {
    setBusy('cancel');
    try { await post(`/api/trades/${tradeId}/cancel`); toast(t('trades.status.cancelled'), 'success'); setConfirmCancel(false); load(true); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }

  if (error) return (
    <div className="mx-auto max-w-lg space-y-4">
      <ErrorBox text={error === 'errors.FORBIDDEN' || error === 'errors.TRADE_NOT_FOUND' ? t(error as any) : error} onRetry={() => load()} />
      <div className="text-center"><Link to="/trades"><Button variant="outline">{t('common.back')}</Button></Link></div>
    </div>
  );
  if (loading || !trade || !isParticipant) return <div className="space-y-4"><Skeleton className="h-16" /><Skeleton className="h-[420px]" /></div>;

  const finished = ['completed', 'cancelled', 'declined', 'expired'].includes(trade.status);
  const open = trade.status === 'open';
  const expiredNow = open && remaining <= 0;

  return (
    <div className="space-y-5">
      <Link to="/trades" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-400 transition hover:text-gold-300"><ArrowLeft size={16} />{t('trades.title')}</Link>

      <PageHeader title={t('trades.room')} icon={<ArrowLeftRight size={20} />}
        action={(
          <>
            <StatusPill tone={statusTone(trade.status)}>{t(`trades.status.${trade.status}` as any)}</StatusPill>
            {open && !expiredNow && <span className="chip border-sky-400/30 font-tech text-sky-200"><Timer size={13} />{t('trades.expiresIn', { time: fmtCountdown(remaining) })}</span>}
            {expiredNow && <span className="chip border-red-400/30 text-red-300">{t('trades.expired')}</span>}
          </>
        )} />

      {/* Partner + status bar */}
      <div className="panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          {other && <Avatar username={other.username} avatar={other.avatar} avatarBg={other.avatarBg} size={46} online={other.online} />}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t('chat.findFriends')}</div>
            {other && <Link to={`/profile/${other.id}`} className="font-display text-lg font-extrabold text-white hover:text-gold-300">{other.username}</Link>}
            <div className="text-xs text-slate-400">{other?.online ? t('chat.online') : t('chat.offline')} · {fmtDateTime(trade.createdAt, lang)}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {trade.status === 'pending' && isReceiver && (
            <>
              <Button variant="gold" loading={busy === 'accept'} onClick={acceptTrade} icon={<Check size={16} />}>{t('trades.accept')}</Button>
              <Button variant="danger" loading={busy === 'decline'} onClick={declineTrade} icon={<X size={16} />}>{t('trades.decline')}</Button>
            </>
          )}
          {trade.status === 'pending' && !isReceiver && <span className="text-sm text-slate-400">{t('trades.status.pending')}...</span>}
          {open && !expiredNow && (
            <>
              <Button variant="danger" size="sm" loading={busy === 'cancel'} onClick={() => setConfirmCancel(true)}>{t('trades.cancel')}</Button>
              <Button variant="gold" size="lg" loading={busy === 'confirm'} disabled={trade.myConfirmed || mine.length + theirs.length === 0} onClick={confirmTrade} icon={<ShieldCheck size={18} />}>
                {trade.myConfirmed ? t('trades.confirmed') : t('trades.confirm')}
              </Button>
            </>
          )}
        </div>
      </div>

      {finished && (
        <div className={clsx('flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm',
          trade.status === 'completed' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200' : 'border-red-500/25 bg-red-500/[0.07] text-red-200')}>
          {trade.status === 'completed' ? <CheckCircle2 size={19} className="mt-0.5 shrink-0" /> : <X size={19} className="mt-0.5 shrink-0" />}
          <div>
            <div className="font-bold">{trade.status === 'completed' ? t('trades.completedTitle') : t(`trades.status.${trade.status}` as any)}</div>
            <p className="mt-0.5 text-xs opacity-80">{trade.status === 'completed' ? `${t('trades.completedText')} ${trade.completedAt ? fmtDateTime(trade.completedAt, lang) : ''}` : t('trades.lockedNote')}</p>
            {trade.status === 'completed' && <Link to="/inventory" className="mt-1.5 inline-block text-xs font-bold underline">{t('nav.inventory')}</Link>}
          </div>
        </div>
      )}

      {open && !expiredNow && trade.myConfirmed && (
        <div className="flex items-center gap-2 rounded-2xl border border-sky-500/25 bg-sky-500/[0.07] px-4 py-3 text-sm text-sky-200">
          <Clock size={17} className="shrink-0" />
          {trade.otherConfirmed ? t('trades.otherConfirmed') : `${t('trades.confirmed')} — ${t('trades.waitingOther')}...`}
        </div>
      )}

      {/* Trade columns */}
      <div className="grid gap-4 lg:grid-cols-[1fr_auto_1fr]">
        <div className="panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">{t('trades.youGive')} <span className="text-xs font-normal text-slate-500">({mine.length}/10)</span></h2>
            <span className="font-tech text-sm font-bold text-slate-300">{num(totalMine)} CR</span>
          </div>
          <TradeItemsPreview items={mine} emptyText={t('trades.emptyTrade')} />
          {open && !expiredNow && (
            <Button variant="outline" size="sm" className="mt-3 w-full" disabled={mine.length >= 10} onClick={() => { setPickQ(''); setPickerOpen(true); }} icon={<Plus size={15} />}>{t('trades.addItem')}</Button>
          )}
          {mine.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {mine.map((it: TradeItem) => (
                <li key={it.tradeItemId} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-1.5 text-xs text-slate-300">
                  <span className="flex min-w-0 items-center gap-2"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: RARITY_HEX[it.item.rarity] }} /><span className="truncate">{it.item.name}</span></span>
                  {open && !expiredNow && <button disabled={busy === `rm-${it.tradeItemId}`} onClick={() => removeItem(it.tradeItemId)} className="shrink-0 rounded-md p-1 text-red-300 transition hover:bg-red-500/15" title={t('trades.remove')}><X size={13} /></button>}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">{t('trades.lockedNote')}</p>
        </div>

        <div className="hidden items-center justify-center lg:flex">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-400/12 text-gold-300 ring-1 ring-gold-400/30"><ArrowLeftRight size={22} /></div>
        </div>

        <div className="panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">{t('trades.youReceive')} <span className="text-xs font-normal text-slate-500">({theirs.length}/10)</span></h2>
            <span className="font-tech text-sm font-bold text-slate-300">{num(totalTheirs)} CR</span>
          </div>
          <TradeItemsPreview items={theirs} emptyText={t('trades.emptyTrade')} />
          {open && (
            <div className="mt-4 space-y-2 border-t border-white/[0.06] pt-3 text-xs text-slate-400">
              <div className="flex items-center justify-between"><span>{t('trades.totalOut')}</span><b className="font-tech text-slate-200">{num(totalMine)} CR</b></div>
              <div className="flex items-center justify-between"><span>{t('trades.totalIn')}</span><b className="font-tech text-slate-200">{num(totalTheirs)} CR</b></div>
              <div className="flex items-center gap-2 pt-2">
                <span className={clsx('flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5', trade.myConfirmed ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-white/10 text-slate-400')}>
                  <Check size={13} />{t('common.you')}: {trade.myConfirmed ? t('trades.confirmed') : '—'}
                </span>
                <span className={clsx('flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5', trade.otherConfirmed ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-white/10 text-slate-400')}>
                  <Check size={13} />{other?.username}: {trade.otherConfirmed ? t('trades.confirmed') : '—'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Item picker */}
      <Modal open={pickerOpen} onClose={() => setPickerOpen(false)} title={t('trades.chooseItems')} size="lg">
        <div className="space-y-4">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input autoFocus className="input pl-9" placeholder={t('trades.searchItems')} value={pickQ} onChange={(e) => setPickQ(e.target.value)} />
          </div>
          {available.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-slate-400">{t('trades.myInventoryEmpty')}</p>
          ) : (
            <div className="grid max-h-[50vh] grid-cols-2 gap-2 overflow-y-auto pr-1 thin-scrollbar sm:grid-cols-3">
              {available.map((m) => (
                <button key={m.inventoryId} disabled={!!busy} onClick={() => addItem(m.inventoryId)}
                  className="group relative flex flex-col items-center rounded-xl border border-white/[0.07] p-3 text-center transition hover:border-gold-400/45 hover:bg-white/[0.03] disabled:opacity-50"
                  style={{ background: `linear-gradient(180deg, ${RARITY_HEX[m.item.rarity]}14, rgba(8,10,14,0.9))` }}>
                  <ItemArt item={m.item} className="h-14 w-full" />
                  <div className="mt-1.5 w-full truncate font-tech text-xs font-bold" style={{ color: m.item.color }}>{m.item.name}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-400"><span style={{ color: RARITY_HEX[m.item.rarity] }}>{t(`rarity.${m.item.rarity}` as any)}</span>· {num(m.item.baseValue)} CR</div>
                  <span className="mt-1.5 flex items-center gap-1 rounded-md bg-gold-400/15 px-2 py-0.5 text-[10px] font-bold text-gold-300 opacity-0 transition group-hover:opacity-100"><Plus size={11} />{t('trades.addItem')}</span>
                </button>
              ))}
            </div>
          )}
          <p className="flex items-center gap-1.5 text-[11px] text-slate-500"><Lock size={12} />{t('trades.maxItems')} {t('trades.lockedNote')}</p>
        </div>
      </Modal>

      <Modal open={completedBanner} onClose={() => setCompletedBanner(false)} title={t('trades.completedTitle')} size="sm"
        footer={<Button variant="gold" onClick={() => setCompletedBanner(false)}>{t('common.close')}</Button>}>
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"><CheckCircle2 size={32} /></div>
          <p className="text-sm text-slate-300">{t('trades.completedText')}</p>
        </div>
      </Modal>

      <ConfirmDialog open={confirmCancel} title={t('trades.cancel')} text={t('trades.lockedNote')} danger loading={busy === 'cancel'}
        confirmLabel={t('trades.cancel')} onConfirm={cancelTrade} onCancel={() => setConfirmCancel(false)} />
    </div>
  );
}
