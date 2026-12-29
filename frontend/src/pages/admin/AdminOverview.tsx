import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Coins, Flag, Layers, Package, ShoppingCart, TrendingDown, TrendingUp, UserCheck, Users, Wifi } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../../i18n';
import { get } from '../../lib/api';
import { fmtDateTime, num, timeAgo } from '../../lib/format';
import { Avatar, ErrorBox, Skeleton } from '../../components/ui';

interface Stats {
  totals: Record<string, number>;
  days: { day: string; signups: number; openings: number; volume: number }[];
  txByType: { type: string; c: number; total: number }[];
  recentUsers: any[];
  recentLogs: { id: number; action: string; admin: string; targetType: string | null; targetId: string | null; createdAt: number; details: any }[];
}

export function AdminOverview() {
  const { t, lang } = useT();
  const [data, setData] = useState<Stats | null>(null);
  const [error, setError] = useState('');
  const [metric, setMetric] = useState<'signups' | 'openings' | 'volume'>('openings');

  const load = useCallback(async () => {
    setError('');
    try { setData(await get<Stats>('/api/admin/stats')); } catch { setError('SERVER_ERROR'); }
  }, []);
  useEffect(() => { load(); const timer = window.setInterval(load, 20000); return () => window.clearInterval(timer); }, [load]);

  if (error) return <ErrorBox text={t('errors.SERVER_ERROR')} onRetry={load} />;
  if (!data) return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>;

  const T = data.totals;
  const cards = [
    { label: t('admin.totalUsers'), value: num(T.users), icon: Users, tone: 'text-sky-300' },
    { label: t('admin.activeUsers'), value: num(T.active7d), icon: UserCheck, tone: 'text-emerald-300' },
    { label: t('admin.onlineUsers'), value: num(T.online), icon: Wifi, tone: 'text-emerald-300' },
    { label: t('admin.newToday'), value: num(T.newToday), icon: TrendingUp, tone: 'text-gold-300' },
    { label: t('admin.totalCasesOpened'), value: num(T.casesOpened), icon: Layers, tone: 'text-violet-300' },
    { label: t('admin.totalItems'), value: num(T.inventoryItems), icon: Package, tone: 'text-sky-300' },
    { label: t('admin.creditsSupply'), value: num(T.creditsSupply), icon: Coins, tone: 'text-gold-300' },
    { label: t('admin.inventoryValue'), value: num(T.inventoryValue), icon: Coins, tone: 'text-gold-300' },
    { label: t('admin.activeListings'), value: num(T.activeListings), icon: ShoppingCart, tone: 'text-sky-300' },
    { label: t('admin.tradesCompleted'), value: num(T.tradesCompleted), icon: Activity, tone: 'text-emerald-300' },
    { label: t('admin.openReports'), value: num(T.openReports), icon: Flag, tone: T.openReports > 0 ? 'text-red-300' : 'text-slate-400' },
    { label: t('admin.earnedToday'), value: num(T.creditsEarnedToday), icon: TrendingUp, tone: 'text-emerald-300' },
  ];

  const maxVal = Math.max(1, ...data.days.map((d) => d[metric]));
  const chartTitle = metric === 'signups' ? t('admin.chartSignups') : metric === 'openings' ? t('admin.chartOpenings') : t('market.history');

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {cards.map((c) => (
          <div key={c.label} className="panel p-4">
            <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{c.label}</span><c.icon size={15} className={c.tone} /></div>
            <div className="mt-2 font-tech text-2xl font-black leading-none text-white">{c.value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        {/* Chart */}
        <div className="panel p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-white">{t('admin.chartTitle')} · <span className="text-gold-300">{chartTitle}</span></h2>
            <div className="flex gap-1 rounded-lg border border-white/10 bg-black/30 p-1">
              {(['signups', 'openings', 'volume'] as const).map((m) => (
                <button key={m} onClick={() => setMetric(m)} className={clsx('rounded-md px-2.5 py-1 text-[11px] font-bold transition', metric === m ? 'bg-gold-400/15 text-gold-300' : 'text-slate-400 hover:text-white')}>
                  {m === 'signups' ? t('admin.chartSignups') : m === 'openings' ? t('admin.chartOpenings') : t('market.history')}
                </button>
              ))}
            </div>
          </div>
          <div className="flex h-48 items-end gap-1.5 sm:gap-2.5">
            {data.days.map((d) => (
              <div key={d.day} className="group relative flex flex-1 flex-col items-center gap-1.5">
                <span className="pointer-events-none absolute -top-6 hidden rounded-md border border-white/10 bg-ink-800 px-1.5 py-0.5 font-tech text-[10px] font-bold text-gold-200 group-hover:block">{num(d[metric])}</span>
                <div className="flex w-full items-end justify-center" style={{ height: 150 }}>
                  <div className="w-full max-w-[26px] rounded-t-md bg-gradient-to-t from-gold-600/50 to-gold-300 transition-all duration-500 group-hover:from-gold-500 group-hover:to-white"
                    style={{ height: `${Math.max(3, (d[metric] / maxVal) * 100)}%` }} />
                </div>
                <span className="text-[9px] text-slate-500">{d.day.slice(5)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Transactions by type */}
        <div className="panel p-5">
          <h2 className="mb-3 font-display text-base font-bold text-white">{t('admin.txByType')}</h2>
          <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1 thin-scrollbar">
            {data.txByType.map((x) => (
              <li key={x.type} className="flex items-center justify-between rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-1.5 text-xs">
                <span className="font-mono text-slate-300">{x.type}</span>
                <span className="flex items-center gap-3"><span className="text-slate-500">×{num(x.c)}</span><b className={clsx('font-tech', x.total >= 0 ? 'text-emerald-300' : 'text-red-300')}>{num(x.total)}</b></span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">{t('admin.recentUsers')}</h2>
            <Link to="/admin/users" className="text-xs font-semibold text-gold-300 hover:underline">{t('common.viewAll')}</Link>
          </div>
          <ul className="space-y-2">
            {data.recentUsers.map((u) => (
              <li key={u.id}>
                <Link to={`/admin/users?q=${u.username}`} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 transition hover:border-gold-400/30">
                  <Avatar username={u.username} avatar={u.avatar} avatarBg={u.avatarBg} size={32} online={u.online} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-white">{u.username} <span className="text-[10px] font-normal text-slate-500">#{u.id}</span></div>
                    <div className="text-[11px] text-slate-400">{timeAgo(u.createdAt, lang)} · {num(u.credits)} CR</div>
                  </div>
                  {u.suspended && <span className="chip border-red-400/30 px-2 py-0.5 text-[10px] text-red-300">{t('admin.suspendedBadge')}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">{t('admin.recentLogs')}</h2>
            <Link to="/admin/logs" className="text-xs font-semibold text-gold-300 hover:underline">{t('common.viewAll')}</Link>
          </div>
          {data.recentLogs.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">{t('admin.noLogs')}</p> : (
            <ul className="space-y-1.5">
              {data.recentLogs.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-xs">
                  <span className="min-w-0 truncate"><b className="font-mono text-gold-300">{l.action}</b> <span className="text-slate-400">· {l.admin} → {l.targetType || '—'} {l.targetId || ''}</span></span>
                  <span className="shrink-0 text-[10px] text-slate-500">{fmtDateTime(l.createdAt, lang)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500"><TrendingDown size={12} />{t('admin.spentToday')}: <b className="font-tech text-slate-300">{num(T.creditsSpentToday)} CR</b></p>
    </div>
  );
}
