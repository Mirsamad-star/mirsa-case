import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight, Bell, Boxes, CheckCircle2, Coins, Flame, Gift, Megaphone, ShoppingCart, Sparkles, Target, Timer, Trophy, Package,
} from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { get, post } from '../lib/api';
import { useErr } from '../lib/useError';
import { fmtCountdown, fmtDuration, num, timeAgo } from '../lib/format';
import { sfx } from '../lib/sound';
import { notificationText } from '../lib/notifyText';
import type { CaseInfo, InventoryItem, Listing, NotificationItem } from '../types';
import { Avatar, Button, Card, EmptyState, RarityBadge, SectionTitle, Skeleton } from '../components/ui';
import { CaseArt } from '../components/CaseArt';
import { ItemCard } from '../components/ItemCard';
import { ItemArt } from '../components/ItemIcon';

interface Daily { canClaim: boolean; amount: number; base: number; step: number; maxBonus: number; streak: number; nextStreak: number; nextAt: number }
interface Mission { code: string; target: number; rewardCredits: number; rewardXp: number; progress: number; claimed: boolean }
interface Opening { id: number; price: number; createdAt: number; caseSlug: string; glowColor: string; item: any }
interface LbRow { rank: number; id: number; username: string; avatar: string; avatarBg: string; level: number; score: number }

function xpProgress(level: number, xp: number) {
  const cur = Math.pow(level - 1, 2) * 100;
  const next = Math.pow(level, 2) * 100;
  return { cur, next, pct: Math.min(100, Math.max(0, ((xp - cur) / (next - cur)) * 100)) };
}

function missionText(t: (k: any) => string, code: string) {
  switch (code) {
    case 'open_cases': return t('nav.cases');
    case 'sell_bot': return t('bot.sellTab');
    case 'use_market': return t('nav.market');
    default: return t('nav.trades');
  }
}

export function Dashboard() {
  const { t, lang } = useT();
  const errText = useErr();
  const user = useApp((s) => s.user)!;
  const setCredits = useApp((s) => s.setCredits);
  const toast = useApp((s) => s.toast);
  const [daily, setDaily] = useState<Daily | null>(null);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [cases, setCases] = useState<CaseInfo[]>([]);
  const [openings, setOpenings] = useState<Opening[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [top, setTop] = useState<LbRow[]>([]);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [announcement, setAnnouncement] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [burst, setBurst] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [claimingMission, setClaimingMission] = useState('');
  const mounted = useRef(true);

  const load = useCallback(async () => {
    try {
      const [ov, ms, cs, op, inv, mk, lb, nf, an] = await Promise.all([
        get<{ credits: number; daily: Daily }>('/api/economy/overview'),
        get<{ items: Mission[] }>('/api/missions'),
        get<{ items: CaseInfo[] }>('/api/cases'),
        get<{ items: Opening[] }>('/api/cases/openings/mine?limit=4'),
        get<{ items: InventoryItem[] }>('/api/inventory?limit=6&sort=newest'),
        get<{ items: Listing[] }>('/api/market/listings?limit=4&sort=newest'),
        get<{ items: LbRow[] }>('/api/leaderboard?period=all&limit=5'),
        get<{ items: NotificationItem[] }>('/api/notifications?limit=3'),
        get<{ items: any[] }>('/api/announcements'),
      ]);
      if (!mounted.current) return;
      setDaily(ov.daily);
      setCredits(ov.credits);
      setMissions(ms.items);
      setCases(cs.items.slice(0, 4));
      setOpenings(op.items);
      setItems(inv.items);
      setListings(mk.items);
      setTop(lb.items);
      setNotifs(nf.items);
      setAnnouncement(an.items[0] || null);
    } catch (e) {
      toast(errText(e), 'error');
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [setCredits, toast, errText]);

  useEffect(() => {
    mounted.current = true;
    load();
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { mounted.current = false; window.clearInterval(timer); };
  }, [load]);

  async function claimDaily() {
    setClaiming(true);
    try {
      const res = await post<{ amount: number; streak: number; credits: number }>('/api/daily/claim');
      setCredits(res.credits);
      setDaily((d) => (d ? { ...d, canClaim: false, streak: res.streak, nextStreak: res.streak, nextAt: (Math.floor(Date.now() / 86400000) + 1) * 86400000 } : d));
      toast(t('notif.daily_claim', { amount: res.amount, streak: res.streak }), 'gold');
      sfx.daily();
      setBurst(true);
      window.setTimeout(() => setBurst(false), 2600);
    } catch (e) {
      toast(errText(e), 'error');
      sfx.error();
    } finally { setClaiming(false); }
  }

  async function claimMission(code: string) {
    setClaimingMission(code);
    try {
      const res = await post<{ credits: number; rewardCredits: number }>(`/api/missions/${code}/claim`);
      setCredits(res.credits);
      setMissions((m) => m.map((x) => (x.code === code ? { ...x, claimed: true } : x)));
      toast(`+${res.rewardCredits} CR`, 'gold');
      sfx.coin();
    } catch (e) {
      toast(errText(e), 'error');
    } finally { setClaimingMission(''); }
  }

  const progress = xpProgress(user.level, user.xp);
  const confetti = useMemo(() => Array.from({ length: 26 }).map((_, i) => ({
    left: Math.random() * 100, dx: (Math.random() - 0.5) * 320, dy: 180 + Math.random() * 260, rot: Math.random() * 720 - 360,
    color: ['#f7cf4d', '#38bdf8', '#a855f7', '#34d399', '#fb7185'][i % 5], delay: Math.random() * 0.4,
  })), [burst]);
  const annTitle = announcement?.title?.[lang] || announcement?.title?.uz;
  const annBody = announcement?.body?.[lang] || announcement?.body?.uz;

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Avatar username={user.username} avatar={user.avatar} avatarBg={user.avatarBg} size={56} online />
          <div>
            <h1 className="font-display text-2xl font-extrabold text-white">{t('dashboard.welcome', { name: user.username })}</h1>
            <p className="mt-0.5 text-sm text-slate-400">{t('dashboard.subtitle')}</p>
          </div>
        </div>
        <div className="glass min-w-[230px] rounded-2xl px-4 py-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-gold-300">{t('common.level')} {user.level}</span>
            <span className="font-tech text-slate-400">{num(user.xp)} / {num(progress.next)} XP</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.07]">
            <motion.div className="h-full rounded-full bg-gradient-to-r from-gold-500 to-gold-300" initial={{ width: 0 }} animate={{ width: `${progress.pct}%` }} transition={{ duration: 0.8 }} />
          </div>
        </div>
      </div>

      {announcement && (
        <div className="gold-border flex items-start gap-3 rounded-2xl bg-gradient-to-r from-gold-400/[0.09] to-transparent px-4 py-3.5">
          <Megaphone size={18} className="mt-0.5 shrink-0 text-gold-300" />
          <div className="min-w-0">
            <div className="text-sm font-bold text-gold-200">{annTitle}</div>
            <p className="mt-0.5 text-sm leading-relaxed text-slate-300">{annBody}</p>
          </div>
        </div>
      )}

      {/* Balance + daily + missions */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="relative overflow-hidden p-5">
          <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-gold-400/20 blur-3xl" />
          <div className="relative flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">{t('dashboard.balance')}</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold-400/15 text-gold-300"><Coins size={18} /></span>
          </div>
          <div className="relative mt-3 flex items-end gap-2">
            <span className="font-tech text-4xl font-black leading-none text-white">{num(user.credits)}</span>
            <span className="pb-1 text-xs font-bold uppercase tracking-wider text-gold-300/70">CR</span>
          </div>
          <div className="relative mt-4 flex gap-2">
            <Link to="/cases" className="flex-1"><Button variant="gold" size="sm" className="w-full" icon={<Boxes size={15} />}>{t('dashboard.quickOpen')}</Button></Link>
            <Link to="/market" className="flex-1"><Button variant="outline" size="sm" className="w-full" icon={<ShoppingCart size={15} />}>{t('nav.market')}</Button></Link>
          </div>
        </Card>

        <Card className="relative overflow-hidden p-5">
          <div className="pointer-events-none absolute -left-10 -bottom-12 h-44 w-44 rounded-full bg-emerald-400/10 blur-3xl" />
          {burst && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {confetti.map((c, i) => (
                <span key={i} className="confetti" style={{ left: `${c.left}%`, top: '40%', background: c.color, animationDelay: `${c.delay}s`, ['--dx' as any]: `${c.dx}px`, ['--dy' as any]: `${c.dy}px`, ['--rot' as any]: `${c.rot}deg` }} />
              ))}
            </div>
          )}
          <div className="relative flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">{t('dashboard.dailyBonus')}</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300"><Gift size={18} /></span>
          </div>
          {daily ? (
            <>
              <div className="relative mt-3 flex items-center gap-3">
                <span className="font-tech text-4xl font-black leading-none text-emerald-300">+{num(daily.amount)}</span>
                <span className="pb-1 text-xs text-slate-400">{t('dashboard.streak', { n: daily.streak })}</span>
              </div>
              <div className="relative mt-3 flex gap-1.5">
                {Array.from({ length: 7 }).map((_, i) => (
                  <span key={i} className={clsx('h-1.5 flex-1 rounded-full', i < Math.min(7, daily.streak) ? 'bg-emerald-400' : 'bg-white/10')} />
                ))}
              </div>
              <div className="relative mt-4 flex items-center justify-between gap-2">
                {daily.canClaim ? (
                  <Button variant="gold" size="sm" loading={claiming} onClick={claimDaily} icon={<Sparkles size={15} />}>{t('dashboard.claimDaily')}</Button>
                ) : (
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-300"><CheckCircle2 size={16} />{t('dashboard.claimedToday')}</span>
                )}
                <span className="flex items-center gap-1 text-[11px] text-slate-400"><Timer size={12} />{fmtDuration(Math.max(0, daily.nextAt - now))}</span>
              </div>
              {!daily.canClaim && <p className="relative mt-2 text-[11px] text-slate-500">{t('dashboard.nextReward', { time: fmtDuration(Math.max(0, daily.nextAt - now)) })} · {t('dashboard.nextAmount', { amount: daily.amount })}</p>}
            </>
          ) : <Skeleton className="mt-4 h-24" />}
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400"><Target size={15} className="text-gold-300" />{t('dashboard.missions')}</span>
            <Link to="/leaderboard" className="text-[11px] font-semibold text-gold-300 hover:underline">{t('nav.leaderboard')}</Link>
          </div>
          {loading ? <Skeleton className="h-36" /> : (
            <ul className="space-y-2.5">
              {missions.map((m) => {
                const done = m.progress >= m.target;
                return (
                  <li key={m.code} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-slate-200">{missionText(t, m.code)} <span className="text-slate-500">· {m.progress}/{m.target}</span></div>
                        <div className="text-[10px] text-slate-500">{t('dashboard.reward', { credits: m.rewardCredits, xp: m.rewardXp })}</div>
                      </div>
                      {m.claimed
                        ? <span className="shrink-0 text-[11px] font-bold text-emerald-400">{t('dashboard.missionClaimed')}</span>
                        : <Button size="xs" variant={done ? 'gold' : 'outline'} disabled={!done} loading={claimingMission === m.code} onClick={() => claimMission(m.code)}>{t('dashboard.missionClaim')}</Button>}
                    </div>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <div className="h-full rounded-full bg-gradient-to-r from-gold-500 to-gold-300 transition-all" style={{ width: `${Math.min(100, (m.progress / m.target) * 100)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Featured cases */}
      <div>
        <SectionTitle title={t('dashboard.featuredCases')} action={<Link to="/cases" className="flex items-center gap-1 text-xs font-semibold text-gold-300 hover:underline">{t('common.viewAll')}<ArrowRight size={14} /></Link>} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {loading && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-56" />)}
          {cases.map((c) => (
            <Link key={c.id} to={`/cases/${c.slug}`} className="group relative overflow-hidden rounded-2xl border border-white/[0.07] p-4 transition-all hover:-translate-y-1 hover:border-gold-400/40"
              style={{ background: `linear-gradient(160deg, ${c.bgFrom}, ${c.bgTo})` }}>
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-extrabold text-white">{t(`case.${c.slug}.name` as any)}</span>
                <span className="font-tech text-xs font-bold text-gold-200">{num(c.price)} CR</span>
              </div>
              <div className="case-stage my-2" style={{ '--glow': c.glowColor } as React.CSSProperties}>
                <CaseArt base={c.baseColor} glow={c.glowColor} uid={`dash-${c.id}`} className="h-28 w-full transition-transform duration-500 group-hover:scale-105" />
              </div>
              <span className="flex items-center justify-between text-xs font-semibold text-slate-300">{t('dashboard.openNow')}<span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gold-400/15 text-gold-300 transition group-hover:bg-gold-400 group-hover:text-ink-950"><ArrowRight size={14} /></span></span>
            </Link>
          ))}
        </div>
      </div>

      {/* Recent openings + items */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle title={t('dashboard.recentOpenings')} action={<Link to="/cases" className="text-xs font-semibold text-gold-300 hover:underline">{t('common.viewAll')}</Link>} />
          {loading ? <Skeleton className="h-40" /> : openings.length === 0 ? (
            <EmptyState icon={<Boxes size={24} />} title={t('dashboard.noOpenings')} action={<Link to="/cases"><Button variant="gold" size="sm">{t('dashboard.quickOpen')}</Button></Link>} />
          ) : (
            <ul className="space-y-2">
              {openings.map((o) => (
                <li key={o.id} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                  <div className="h-12 w-20 shrink-0"><ItemArt item={{ ...o.item, id: o.item.id }} className="h-full w-full" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-white">{o.item.name}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400"><span>{t(`case.${o.caseSlug}.name` as any)}</span><span>·</span><span>{timeAgo(o.createdAt, lang)}</span></div>
                  </div>
                  <div className="text-right">
                    <RarityBadge rarity={o.item.rarity} />
                    <div className="mt-1 font-tech text-xs font-bold text-slate-300">{num(o.item.baseValue)} CR</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <SectionTitle title={t('dashboard.recentItems')} action={<Link to="/inventory" className="text-xs font-semibold text-gold-300 hover:underline">{t('common.viewAll')}</Link>} />
          {loading ? <Skeleton className="h-40" /> : items.length === 0 ? (
            <EmptyState icon={<Package size={24} />} title={t('dashboard.noItems')} action={<Link to="/cases"><Button variant="gold" size="sm">{t('dashboard.quickOpen')}</Button></Link>} />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {items.map((it) => (
                <Link key={it.id} to="/inventory" className="block">
                  <ItemCard item={it.item} compact className="h-full" />
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Market + leaderboard + notifications */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <SectionTitle title={<span className="flex items-center gap-2"><ShoppingCart size={17} className="text-gold-300" />{t('dashboard.marketHighlights')}</span>} action={<Link to="/market" className="text-xs font-semibold text-gold-300 hover:underline">{t('common.viewAll')}</Link>} />
          {loading ? <Skeleton className="h-40" /> : listings.length === 0 ? (
            <EmptyState icon={<ShoppingCart size={22} />} title={t('dashboard.noListings')} />
          ) : (
            <ul className="space-y-2">
              {listings.map((l) => (
                <li key={l.id}>
                  <Link to="/market" className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 transition hover:border-gold-400/30">
                    <div className="h-10 w-16 shrink-0"><ItemArt item={l.item} className="h-full w-full" /></div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-bold text-white">{l.item.name}</div>
                      <div className="truncate text-[11px] text-slate-400">{l.seller.username}</div>
                    </div>
                    <span className="font-tech text-sm font-bold text-gold-200">{num(l.price)} CR</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <SectionTitle title={<span className="flex items-center gap-2"><Trophy size={17} className="text-gold-300" />{t('dashboard.leaderboardPreview')}</span>} action={<Link to="/leaderboard" className="text-xs font-semibold text-gold-300 hover:underline">{t('common.viewAll')}</Link>} />
          {loading ? <Skeleton className="h-40" /> : top.length === 0 ? (
            <EmptyState icon={<Trophy size={22} />} title={t('leaderboard.empty')} />
          ) : (
            <ul className="space-y-2">
              {top.map((p) => (
                <li key={p.id}>
                  <Link to={`/profile/${p.id}`} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 transition hover:border-gold-400/30">
                    <span className={clsx('w-6 text-center font-display text-xs font-black', p.rank === 1 ? 'text-gold-300' : p.rank === 2 ? 'text-slate-300' : p.rank === 3 ? 'text-amber-600' : 'text-slate-500')}>#{p.rank}</span>
                    <Avatar username={p.username} avatar={p.avatar} avatarBg={p.avatarBg} size={30} />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-white">{p.username}</span>
                    <span className="font-tech text-xs font-bold text-gold-300">{num(p.score)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <SectionTitle title={<span className="flex items-center gap-2"><Bell size={17} className="text-gold-300" />{t('nav.notifications')}</span>} action={<Link to="/notifications" className="text-xs font-semibold text-gold-300 hover:underline">{t('common.viewAll')}</Link>} />
          {loading ? <Skeleton className="h-40" /> : notifs.length === 0 ? (
            <EmptyState icon={<Bell size={22} />} title={t('notif.empty')} text={t('notif.emptyHint')} />
          ) : (
            <ul className="space-y-2">
              {notifs.map((n) => (
                <li key={n.id} className={clsx('rounded-xl border px-3 py-2.5 text-[13px]', n.readAt ? 'border-white/[0.06] bg-white/[0.02] text-slate-400' : 'border-gold-400/20 bg-gold-400/[0.05] text-slate-200')}>
                  <NotifLine n={n} />
                  <div className="mt-1 text-[10px] text-slate-500">{timeAgo(n.createdAt, lang)}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

export function NotifLine({ n }: { n: NotificationItem }) {
  const { t } = useT();
  // Shared formatter: every notification type is translated in all three languages.
  return <span>{notificationText(t as any, n)}</span>;
}

void Flame;
