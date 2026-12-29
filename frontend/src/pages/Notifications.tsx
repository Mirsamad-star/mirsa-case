import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Gift, Info } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { get, post } from '../lib/api';
import { notificationText } from '../lib/notifyText';
import { fmtDateTime, timeAgo } from '../lib/format';
import type { NotificationItem } from '../types';
import { Button, EmptyState, ErrorBox, PageHeader, Pagination, Skeleton } from '../components/ui';

const LIMIT = 20;

export function NotificationsPage() {
  const { t, lang } = useT();
  const unread = useApp((s) => s.unread);
  const setUnread = useApp((s) => s.setUnread);
  const lastNotification = useApp((s) => s.lastNotification);
  const toast = useApp((s) => s.toast);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [marking, setMarking] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await get<{ items: NotificationItem[]; unread: number; total: number }>(`/api/notifications?page=${page}&limit=${LIMIT}`);
      setItems(res.items); setUnread(res.unread); setTotal(res.total);
    } catch { if (!silent) setError('SERVER_ERROR'); } finally { if (!silent) setLoading(false); }
  }, [page, setUnread]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (lastNotification) load(true); }, [lastNotification, load]);

  async function markAll() {
    setMarking(true);
    try {
      await post('/api/notifications/read-all');
      setItems((list) => list.map((n) => ({ ...n, readAt: n.readAt ?? Date.now() })));
      setUnread(0);
    } catch { toast(t('errors.SERVER_ERROR'), 'error'); } finally { setMarking(false); }
  }

  async function markOne(n: NotificationItem) {
    if (n.readAt) return;
    setItems((list) => list.map((x) => (x.id === n.id ? { ...x, readAt: Date.now() } : x)));
    setUnread(Math.max(0, unread - 1));
    try { await post(`/api/notifications/${n.id}/read`); } catch { /* keep optimistic state */ }
  }

  return (
    <div>
      <PageHeader title={t('notif.title')} icon={<Bell size={20} />}
        action={<Button variant="outline" size="sm" loading={marking} disabled={unread === 0} onClick={markAll} icon={<CheckCheck size={15} />}>{t('notif.markAllRead')}</Button>} />

      {unread > 0 && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-gold-400/25 bg-gold-400/[0.07] px-3.5 py-2.5 text-sm text-gold-200">
          <Gift size={16} />{unread} · {t('notif.title')}
        </div>
      )}

      {error && <ErrorBox text={t('errors.SERVER_ERROR')} onRetry={() => load()} />}
      {loading && <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>}

      {!loading && !error && items.length === 0 && (
        <EmptyState icon={<Bell size={26} />} title={t('notif.empty')} text={t('notif.emptyHint')} />
      )}

      {!loading && !error && items.length > 0 && (
        <>
          <ul className="space-y-2">
            {items.map((n) => {
              const isAch = n.type === 'achievement';
              const isGold = ['daily_claim', 'achievement', 'rare_pull', 'level_up', 'mission_complete'].includes(n.type);
              return (
                <li key={n.id}>
                  <button onClick={() => markOne(n)} className={clsx('flex w-full items-start gap-3 rounded-2xl border px-4 py-3.5 text-left transition hover:border-gold-400/35',
                    n.readAt ? 'border-white/[0.06] bg-white/[0.02]' : 'border-gold-400/25 bg-gold-400/[0.055]')}>
                    <span className={clsx('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', isGold ? 'bg-gold-400/15 text-gold-300' : 'bg-sky-400/12 text-sky-300')}>
                      {isGold ? <Gift size={17} /> : <Info size={17} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm leading-relaxed text-slate-100">{notificationText(t as any, n)}</span>
                      <span className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                        <span title={fmtDateTime(n.createdAt, lang)}>{timeAgo(n.createdAt, lang)}</span>
                        {isAch && <span className="text-gold-300/80">{t('profile.achievements')}</span>}
                      </span>
                    </span>
                    {!n.readAt && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-gold-400 shadow-[0_0_10px_rgba(247,207,77,0.9)]" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <Pagination page={page} limit={LIMIT} total={total} onPage={setPage} />
        </>
      )}
    </div>
  );
}
