import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Crown, Medal, Trophy } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { get, qs } from '../lib/api';
import { useErr } from '../lib/useError';
import { num } from '../lib/format';
import { Avatar, ErrorBox, PageHeader, Skeleton, Tabs } from '../components/ui';

interface Row {
  rank: number; id: number; username: string; avatar: string; avatarBg: string; level: number; xp: number;
  items: number; collectionScore: number; casesOpened: number; trades: number; score: number;
}
type Period = 'daily' | 'weekly' | 'monthly' | 'all';

export function LeaderboardPage() {
  const { t } = useT();
  const errText = useErr();
  const user = useApp((s) => s.user);
  const [period, setPeriod] = useState<Period>('all');
  const [rows, setRows] = useState<Row[]>([]);
  const [me, setMe] = useState<Row | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await get<{ items: Row[]; me: Row | null; total: number }>(`/api/leaderboard${qs({ period, limit: 100 })}`);
      setRows(res.items); setMe(res.me); setTotal(res.total);
    } catch (e) { setError(errText(e)); } finally { setLoading(false); }
  }, [period, errText]);

  useEffect(() => { load(); }, [load]);

  const top3 = rows.slice(0, 3);
  const rest = rows.slice(3);
  const podiumOrder = [top3[1], top3[0], top3[2]].filter(Boolean);
  const heights = [128, 168, 104];
  const medalColor = ['text-slate-300', 'text-gold-300', 'text-amber-600'];

  return (
    <div>
      <PageHeader title={t('leaderboard.title')} subtitle={t('leaderboard.subtitle')} icon={<Trophy size={20} />} />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs<Period> value={period} onChange={setPeriod} tabs={[
          { value: 'daily', label: t('leaderboard.daily') },
          { value: 'weekly', label: t('leaderboard.weekly') },
          { value: 'monthly', label: t('leaderboard.monthly') },
          { value: 'all', label: t('leaderboard.all') },
        ]} />
        <p className="max-w-xl text-[11px] leading-relaxed text-slate-500">{t('leaderboard.scoreHint')}</p>
      </div>

      {error && <ErrorBox text={error} onRetry={load} />}
      {loading && <div className="space-y-4"><Skeleton className="h-64" /><Skeleton className="h-72" /></div>}

      {!loading && !error && rows.length === 0 && (
        <div className="panel px-6 py-14 text-center">
          <Trophy size={34} className="mx-auto mb-3 text-gold-300/70" />
          <p className="font-display text-lg font-bold text-white">{t('leaderboard.empty')}</p>
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
        <>
          {/* Podium */}
          <div className="panel relative mb-5 overflow-hidden px-3 pb-0 pt-8 sm:px-8">
            <div className="pointer-events-none absolute left-1/2 top-0 h-64 w-[520px] -translate-x-1/2 rounded-full bg-gold-400/10 blur-[90px]" />
            <div className="relative mx-auto flex max-w-2xl items-end justify-center gap-2 sm:gap-6">
              {podiumOrder.map((p) => {
                const place = p.rank;
                const h = place === 1 ? heights[1] : place === 2 ? heights[0] : heights[2];
                return (
                  <motion.div key={p.id} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: place * 0.12, type: 'spring', stiffness: 180, damping: 18 }}
                    className="flex w-1/3 max-w-[200px] flex-col items-center">
                    <div className="relative mb-3">
                      {place === 1 && <motion.div animate={{ y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 2.2 }} className="absolute -top-9 left-1/2 -translate-x-1/2 text-gold-300 drop-shadow-[0_0_12px_rgba(247,207,77,0.8)]"><Crown size={30} fill="currentColor" /></motion.div>}
                      <Link to={`/profile/${p.id}`}>
                        <div className={clsx('rounded-full p-1.5', place === 1 ? 'bg-gradient-to-br from-gold-300 to-gold-600 shadow-[0_0_34px_-4px_rgba(247,207,77,0.8)]' : 'bg-white/10')}>
                          <Avatar username={p.username} avatar={p.avatar} avatarBg={p.avatarBg} size={place === 1 ? 76 : 60} online={false} />
                        </div>
                      </Link>
                      <span className={clsx('absolute -bottom-2 left-1/2 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border border-white/15 bg-ink-900 font-display text-xs font-black', medalColor[place - 1])}>{place}</span>
                    </div>
                    <Link to={`/profile/${p.id}`} className="max-w-full truncate px-1 text-center font-display text-sm font-extrabold text-white hover:text-gold-300 sm:text-base">{p.username}</Link>
                    <div className="mt-0.5 text-[11px] text-slate-400">{t('common.level')} {p.level} · {num(p.score)}</div>
                    <motion.div initial={{ height: 0 }} animate={{ height: h }} transition={{ delay: 0.2 + place * 0.1, duration: 0.7, type: 'spring', stiffness: 120, damping: 16 }}
                      className={clsx('mt-3 flex w-full items-start justify-center rounded-t-2xl pt-3',
                        place === 1 ? 'bg-gradient-to-b from-gold-400/40 via-gold-500/15 to-transparent' : place === 2 ? 'bg-gradient-to-b from-slate-300/25 via-slate-400/10 to-transparent' : 'bg-gradient-to-b from-amber-700/30 via-amber-800/10 to-transparent')}>
                      <span className={clsx('font-display text-2xl font-black', place === 1 ? 'text-gold-200' : 'text-white/70')}>#{place}</span>
                    </motion.div>
                  </motion.div>
                );
              })}
            </div>
          </div>

          {/* My rank */}
          <div className="gold-border mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-gold-400/[0.09] to-transparent px-4 py-3.5">
            {me ? (
              <>
                <div className="flex items-center gap-3">
                  <span className="font-display text-lg font-black text-gold-300">#{me.rank}</span>
                  <Avatar username={me.username} avatar={me.avatar} avatarBg={me.avatarBg} size={34} />
                  <span className="font-bold text-white">{me.username}</span>
                  <span className="chip px-2 py-0.5 text-[10px] text-slate-300">{t('common.you')}</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 font-tech text-sm text-slate-300">
                  <span>{t('leaderboard.items')}: <b className="text-white">{num(me.items)}</b></span>
                  <span>{t('leaderboard.casesOpened')}: <b className="text-white">{num(me.casesOpened)}</b></span>
                  <span>{t('leaderboard.trades')}: <b className="text-white">{num(me.trades)}</b></span>
                  <span>{t('leaderboard.score')}: <b className="text-gold-200">{num(me.score)}</b></span>
                </div>
              </>
            ) : <p className="text-sm text-slate-300">{t('leaderboard.notRanked')}</p>}
          </div>

          {/* Table */}
          <div className="panel overflow-hidden">
            <div className="overflow-x-auto thin-scrollbar">
              <table className="table-base min-w-[760px]">
                <thead>
                  <tr>
                    <th>{t('leaderboard.rank')}</th>
                    <th>{t('leaderboard.player')}</th>
                    <th className="text-right">{t('leaderboard.items')}</th>
                    <th className="text-right">{t('leaderboard.collectionScore')}</th>
                    <th className="text-right">{t('leaderboard.casesOpened')}</th>
                    <th className="text-right">{t('leaderboard.trades')}</th>
                    <th className="text-right">{t('leaderboard.xp')}</th>
                    <th className="text-right">{t('leaderboard.score')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rest.map((r) => (
                    <tr key={r.id} className={clsx(user?.id === r.id && 'bg-gold-400/[0.06]')}>
                      <td className="font-display font-bold text-slate-400">{r.rank}</td>
                      <td>
                        <Link to={`/profile/${r.id}`} className="flex items-center gap-2.5 hover:text-gold-300">
                          <Avatar username={r.username} avatar={r.avatar} avatarBg={r.avatarBg} size={30} />
                          <span className="font-semibold text-white">{r.username}</span>
                          <span className="text-[10px] text-slate-500">Lv {r.level}</span>
                        </Link>
                      </td>
                      <td className="text-right font-tech text-slate-300">{num(r.items)}</td>
                      <td className="text-right font-tech text-slate-300">{num(r.collectionScore)}</td>
                      <td className="text-right font-tech text-slate-300">{num(r.casesOpened)}</td>
                      <td className="text-right font-tech text-slate-300">{num(r.trades)}</td>
                      <td className="text-right font-tech text-slate-300">{num(r.xp)}</td>
                      <td className="text-right font-tech font-bold text-gold-200">{num(r.score)}</td>
                    </tr>
                  ))}
                  {rest.length === 0 && (
                    <tr><td colSpan={8} className="py-8 text-center text-sm text-slate-500">{total <= 3 ? t('leaderboard.empty') : ''}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {top3.length > 0 && (
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-500"><Medal size={12} />{t('leaderboard.scoreHint')}</p>
          )}
        </>
      )}
    </div>
  );
}
