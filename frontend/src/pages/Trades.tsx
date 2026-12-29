import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, Check, Clock, Plus, Repeat, Search, Send, X } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { get, post } from '../lib/api';
import { useErr } from '../lib/useError';
import { fmtCountdown, fmtDateTime, num } from '../lib/format';
import { onEvent } from '../lib/realtime';
import type { Item, PublicUser } from '../types';
import { Avatar, Button, EmptyState, ErrorBox, Modal, PageHeader, Skeleton, StatusPill } from '../components/ui';
import { ItemArt } from '../components/ItemIcon';

export interface TradeItem { tradeItemId: number; inventoryId: number; ownerId: number; item: Item }
export interface TradeDetail {
  id: number; status: string; sender: PublicUser; receiver: PublicUser;
  senderItems: TradeItem[]; receiverItems: TradeItem[];
  senderConfirmed: boolean; receiverConfirmed: boolean; myConfirmed: boolean; otherConfirmed: boolean;
  expiresAt: number | null; createdAt: number; updatedAt: number; completedAt: number | null; me: number;
}
interface MyItem { inventoryId: number; item: Item }

export function statusTone(status: string): 'green' | 'red' | 'amber' | 'blue' | 'slate' | 'violet' {
  switch (status) {
    case 'pending': return 'amber';
    case 'open': return 'blue';
    case 'completed': return 'green';
    case 'declined': case 'cancelled': return 'red';
    default: return 'slate';
  }
}

export function TradesPage() {
  const { t, lang } = useT();
  const errText = useErr();
  const user = useApp((s) => s.user)!;
  const toast = useApp((s) => s.toast);
  const navigate = useNavigate();
  const [active, setActive] = useState<TradeDetail[]>([]);
  const [history, setHistory] = useState<TradeDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<PublicUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [target, setTarget] = useState<PublicUser | null>(null);
  const [sending, setSending] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await get<{ active: TradeDetail[]; history: TradeDetail[] }>('/api/trades');
      setActive(res.active); setHistory(res.history);
    } catch (e) { if (!silent) setError(errText(e)); } finally { if (!silent) setLoading(false); }
  }, [errText]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => onEvent((e) => { if (e.type === 'trade:update' || e.type === 'friends:update') load(true); }), [load]);

  useEffect(() => {
    if (!newOpen) return;
    const term = q.trim();
    if (term.length < 1) { setResults([]); return; }
    setSearching(true);
    const id = window.setTimeout(() => {
      get<{ items: PublicUser[] }>(`/api/users/search?q=${encodeURIComponent(term)}`).then((r) => setResults(r.items)).catch(() => {}).finally(() => setSearching(false));
    }, 250);
    return () => window.clearTimeout(id);
  }, [q, newOpen]);

  async function sendRequest() {
    if (!target || sending) return;
    setSending(true);
    try {
      const res = await post<{ trade: TradeDetail }>('/api/trades', { receiverId: target.id });
      toast(t('trades.requestSent'), 'success');
      setNewOpen(false); setTarget(null); setQ(''); setResults([]);
      navigate(`/trades/${res.trade.id}`);
    } catch (e) { toast(errText(e), 'error'); } finally { setSending(false); }
  }

  async function accept(id: number) {
    setBusyId(id);
    try { await post(`/api/trades/${id}/accept`); toast(t('trades.status.open'), 'success'); load(true); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusyId(null); }
  }
  async function decline(id: number) {
    setBusyId(id);
    try { await post(`/api/trades/${id}/decline`); load(true); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusyId(null); }
  }
  async function cancel(id: number) {
    setBusyId(id);
    try { await post(`/api/trades/${id}/cancel`); toast(t('trades.status.cancelled'), 'success'); load(true); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusyId(null); }
  }

  const incoming = active.filter((x) => x.status === 'pending' && x.receiver.id === user.id);
  const outgoing = active.filter((x) => x.status === 'pending' && x.sender.id === user.id);
  const open = active.filter((x) => x.status === 'open');

  const Row = ({ tr, children }: { tr: TradeDetail; children?: React.ReactNode }) => {
    const other = tr.sender.id === user.id ? tr.receiver : tr.sender;
    return (
      <div className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar username={other.username} avatar={other.avatar} avatarBg={other.avatarBg} size={42} online={other.online} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/profile/${other.id}`} className="truncate font-display text-sm font-bold text-white hover:text-gold-300">{other.username}</Link>
              <StatusPill tone={statusTone(tr.status)}>{t(`trades.status.${tr.status}` as any)}</StatusPill>
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {tr.status === 'pending' ? (tr.sender.id === user.id ? t('trades.to', { name: other.username }) : t('trades.from', { name: other.username })) : fmtDateTime(tr.updatedAt, lang)}
              {' · '}{t('trades.youGive')}: {tr.sender.id === user.id ? tr.senderItems.length : tr.receiverItems.length} · {t('trades.youReceive')}: {tr.sender.id === user.id ? tr.receiverItems.length : tr.senderItems.length}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {children}
          <Link to={`/trades/${tr.id}`}><Button size="sm" variant="outline">{t('trades.openRoom')}</Button></Link>
        </div>
      </div>
    );
  };

  return (
    <div>
      <PageHeader title={t('trades.title')} subtitle={t('trades.subtitle')} icon={<Repeat size={20} />}
        action={<Button variant="gold" icon={<Plus size={16} />} onClick={() => { setNewOpen(true); setTarget(null); setQ(''); setResults([]); }}>{t('trades.new')}</Button>} />

      {error && <ErrorBox text={error} onRetry={() => load()} />}
      {loading && <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>}

      {!loading && !error && (
        <div className="space-y-7">
          <section>
            <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white"><Send size={16} className="text-gold-300" />{t('trades.incoming')}
              {incoming.length > 0 && <span className="rounded-full bg-gold-400 px-2 py-0.5 text-[10px] font-black text-ink-950">{incoming.length}</span>}</h2>
            {incoming.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-center text-sm text-slate-500">{t('trades.noActive')}</p> : (
              <div className="space-y-3">
                {incoming.map((tr) => (
                  <Row key={tr.id} tr={tr}>
                    <Button size="sm" variant="gold" loading={busyId === tr.id} onClick={() => accept(tr.id)} icon={<Check size={15} />}>{t('trades.accept')}</Button>
                    <Button size="sm" variant="danger" loading={busyId === tr.id} onClick={() => decline(tr.id)} icon={<X size={15} />}>{t('trades.decline')}</Button>
                  </Row>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white"><Clock size={16} className="text-sky-300" />{t('trades.outgoing')}</h2>
            {outgoing.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-center text-sm text-slate-500">{t('trades.noActive')}</p> : (
              <div className="space-y-3">
                {outgoing.map((tr) => (
                  <Row key={tr.id} tr={tr}>
                    <Button size="sm" variant="danger" loading={busyId === tr.id} onClick={() => cancel(tr.id)}>{t('trades.cancel')}</Button>
                  </Row>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white"><ArrowLeftRight size={16} className="text-gold-300" />{t('trades.active')}</h2>
            {open.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-center text-sm text-slate-500">{t('trades.noActive')}</p> : (
              <div className="space-y-3">
                {open.map((tr) => <Row key={tr.id} tr={tr} />)}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-3 font-display text-base font-bold text-white">{t('trades.history')}</h2>
            {history.length === 0 ? <EmptyState icon={<Repeat size={24} />} title={t('trades.noHistory')} /> : (
              <div className="space-y-3">
                {history.map((tr) => <Row key={tr.id} tr={tr} />)}
              </div>
            )}
          </section>
        </div>
      )}

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title={t('trades.newTitle')} size="md"
        footer={(
          <>
            <Button variant="ghost" onClick={() => setNewOpen(false)}>{t('common.cancel')}</Button>
            <Button variant="gold" disabled={!target} loading={sending} onClick={sendRequest} icon={<Send size={15} />}>{t('trades.sendRequest')}</Button>
          </>
        )}>
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-slate-400">{t('trades.notFriendsNote')}</p>
          {target ? (
            <div className="flex items-center justify-between rounded-xl border border-gold-400/30 bg-gold-400/[0.07] px-3.5 py-3">
              <div className="flex items-center gap-3">
                <Avatar username={target.username} avatar={target.avatar} avatarBg={target.avatarBg} size={38} online={target.online} />
                <div><div className="font-bold text-white">{target.username}</div><div className="text-[11px] text-slate-400">{t('common.level')} {target.level}</div></div>
              </div>
              <Button size="xs" variant="ghost" onClick={() => setTarget(null)}>{t('common.cancel')}</Button>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input autoFocus className="input pl-9" placeholder={t('trades.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <div className="max-h-64 space-y-1.5 overflow-y-auto thin-scrollbar">
                {searching && <div className="py-4 text-center text-xs text-slate-500">{t('common.loading')}</div>}
                {!searching && q.trim().length > 0 && results.length === 0 && <div className="py-4 text-center text-xs text-slate-500">{t('trades.noUsers')}</div>}
                {results.map((u) => (
                  <button key={u.id} onClick={() => setTarget(u)} className="flex w-full items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-left transition hover:border-gold-400/35">
                    <Avatar username={u.username} avatar={u.avatar} avatarBg={u.avatarBg} size={34} online={u.online} />
                    <div className="min-w-0 flex-1"><div className="truncate text-sm font-bold text-white">{u.username}</div><div className="text-[11px] text-slate-400">{t('common.level')} {u.level}</div></div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}

export function TradeItemsPreview({ items, emptyText }: { items: TradeItem[]; emptyText: string }) {
  const { t } = useT();
  if (items.length === 0) return <p className="rounded-xl border border-dashed border-white/10 px-3 py-5 text-center text-xs text-slate-500">{emptyText}</p>;
  return (
    <ul className="space-y-2">
      {items.map((it) => (
        <li key={it.tradeItemId} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
          <div className="h-10 w-16 shrink-0"><ItemArt item={it.item} className="h-full w-full" /></div>
          <div className="min-w-0 flex-1"><div className="truncate text-[13px] font-bold text-white">{it.item.name}</div><div className="truncate text-[11px] text-slate-400">{t('item.marketValue')}: {num(it.item.baseValue)} CR</div></div>
        </li>
      ))}
    </ul>
  );
}

void clsx; void fmtCountdown;
