import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Boxes, Coins, Flame, Gift, ShieldCheck, Sparkles, Swords, Trophy, Users } from 'lucide-react';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { get } from '../lib/api';
import { num } from '../lib/format';
import { RARITY_HEX } from '../lib/constants';
import type { CaseInfo } from '../types';
import { CaseArt } from '../components/CaseArt';
import { Avatar, Button, RarityBadge, SectionTitle, Skeleton } from '../components/ui';
import { HeroScene } from '../components/three/Viewers';
import { onEvent } from '../lib/realtime';

interface Stats { users: number; casesOpened: number; items: number; listings: number; creditsSupply: number }
interface Drop { username: string; itemName: string; rarity: string; value: number }
interface LbRow { rank: number; id: number; username: string; avatar: string; avatarBg: string; level: number; score: number; collectionScore: number }

export function Home() {
  const { t } = useT();
  const user = useApp((s) => s.user);
  const drops = useApp((s) => s.drops);
  const quality = user?.quality || 'high';
  const [stats, setStats] = useState<Stats | null>(null);
  const [cases, setCases] = useState<CaseInfo[]>([]);
  const [top, setTop] = useState<LbRow[]>([]);
  const [apiDrops, setApiDrops] = useState<Drop[]>([]);

  useEffect(() => {
    get<{ items: CaseInfo[] }>('/api/cases').then((r) => setCases((r.items || []).slice(0, 5))).catch(() => {});
    get<Stats>('/api/public/stats').then(setStats).catch(() => {});
    get<{ items: LbRow[] }>('/api/leaderboard?period=all&limit=5').then((r) => setTop(r.items || [])).catch(() => {});
    get<{ items: Drop[] }>('/api/public/drops').then((r) => setApiDrops(r.items || [])).catch(() => {});
    return onEvent((e) => { if (e.type === 'global:drop') setApiDrops((prev) => [e.drop, ...prev].slice(0, 10)); });
  }, []);

  const liveDrops = [...drops.map((d) => ({ ...d })), ...apiDrops].slice(0, 8);
  const statCards = [
    { label: t('home.statPlayers'), value: stats?.users, icon: Users },
    { label: t('home.statCasesOpened'), value: stats?.casesOpened, icon: Boxes },
    { label: t('home.statItems'), value: stats?.items, icon: Sparkles },
    { label: t('home.statListings'), value: stats?.listings, icon: Flame },
  ];
  const steps = [
    { t: t('home.how1t'), d: t('home.how1d'), icon: Users },
    { t: t('home.how2t'), d: t('home.how2d'), icon: Boxes },
    { t: t('home.how3t'), d: t('home.how3d'), icon: Gift },
    { t: t('home.how4t'), d: t('home.how4d'), icon: Swords },
  ];

  return (
    <div className="relative">
      {/* Hero */}
      <section className="relative mx-auto max-w-7xl px-4 pb-10 pt-6 sm:px-6 lg:pt-10">
        <div className="grid items-center gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <span className="chip border-gold-400/30 bg-gold-400/10 text-gold-200"><ShieldCheck size={13} />{t('home.heroBadge')}</span>
            <h1 className="mt-5 font-display text-4xl font-black leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
              {t('home.heroTitle1')}<br />
              <span className="gold-text text-shadow-glow">{t('home.heroTitle2')}</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">{t('home.heroSubtitle')}</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to={user ? '/cases' : '/register'}>
                <Button variant="gold" size="lg" icon={<Boxes size={19} />}>{t('home.ctaOpenCase')}</Button>
              </Link>
              <a href="#cases">
                <Button variant="outline" size="lg" icon={<ArrowRight size={18} />}>{t('home.ctaExplore')}</Button>
              </a>
            </div>
            <div className="mt-8 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4">
              {statCards.map((s) => (
                <div key={s.label} className="glass rounded-xl px-3 py-3">
                  <s.icon size={15} className="mb-1.5 text-gold-300" />
                  <div className="font-tech text-xl font-extrabold leading-none text-white">{s.value === undefined ? <Skeleton className="h-5 w-12" /> : num(s.value)}</div>
                  <div className="mt-1 text-[11px] leading-tight text-slate-400">{s.label}</div>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8, delay: 0.1 }} className="relative">
            <div className="pointer-events-none absolute inset-x-10 top-10 h-56 rounded-full bg-gold-400/20 blur-[90px]" />
            <HeroScene quality={quality} height={420} className="relative" />
            <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 text-center text-[11px] uppercase tracking-[0.2em] text-slate-500">
              <span className="text-gold-300">MIRSA</span> · 10 cases · 500+ items
            </div>
          </motion.div>
        </div>
      </section>

      {/* Featured cases */}
      <section id="cases" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-10 sm:px-6">
        <SectionTitle title={t('home.featuredCases')} subtitle={t('home.featuredSubtitle')}
          action={<Link to="/cases" className="hidden sm:block"><Button variant="outline" size="sm">{t('common.viewAll')}<ArrowRight size={15} /></Button></Link>} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {cases.length === 0 && Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-72" />)}
          {cases.map((c, i) => (
            <motion.div key={c.id} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }}>
              <Link to={user ? `/cases/${c.slug}` : '/register'} className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/[0.07] p-4 transition-all duration-300 hover:-translate-y-1 hover:border-gold-400/40"
                style={{ background: `linear-gradient(165deg, ${c.bgFrom}, ${c.bgTo})` }}>
                <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full opacity-40 blur-3xl transition-opacity group-hover:opacity-70" style={{ background: c.glowColor }} />
                <div className="flex items-start justify-between">
                  <span className="chip text-[10px] font-bold" style={{ color: c.glowColor, borderColor: `${c.glowColor}55`, background: `${c.glowColor}14` }}>{t('cases.itemsInPool', { n: c.poolCount || 0 })}</span>
                  <span className="font-tech text-sm font-extrabold text-white/90">{num(c.price)} <span className="text-[10px] text-white/50">CR</span></span>
                </div>
                <div className="case-stage my-3" style={{ '--glow': c.glowColor } as React.CSSProperties}>
                  <CaseArt base={c.baseColor} glow={c.glowColor} uid={`home-${c.id}`} className="h-36 w-full transition-transform duration-500 group-hover:scale-105" />
                </div>
                <h3 className="font-display text-[15px] font-extrabold leading-tight text-white">{t(`case.${c.slug}.name` as any)}</h3>
                <p className="mt-1 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-400">{t(`case.${c.slug}.desc` as any)}</p>
                <div className="mt-3 flex items-center justify-between border-t border-white/[0.07] pt-3">
                  <span className="text-xs font-semibold text-slate-300">{t('cases.openCase')}</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gold-400/15 text-gold-300 transition group-hover:bg-gold-400 group-hover:text-ink-950"><ArrowRight size={16} /></span>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <SectionTitle title={t('home.howTitle')} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.06 }}
              className="glass relative overflow-hidden rounded-2xl p-5">
              <span className="absolute -right-1 -top-3 font-display text-[76px] font-black leading-none text-white/[0.04]">{i + 1}</span>
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gold-400/12 text-gold-300 ring-1 ring-gold-400/25"><s.icon size={20} /></div>
              <h3 className="font-display text-base font-bold text-white">{s.t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{s.d}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Live drops + top players */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="panel p-5">
            <SectionTitle title={<span className="flex items-center gap-2"><Flame size={19} className="text-orange-400" />{t('home.liveDrops')}</span>} />
            {liveDrops.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-slate-400">{t('home.liveDropsEmpty')}</p>
            ) : (
              <ul className="space-y-2">
                {liveDrops.map((d, i) => (
                  <motion.li key={`${d.itemName}-${i}-${d.username}`} layout initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-white">{d.itemName}</div>
                      <div className="text-xs text-slate-400">{d.username}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <RarityBadge rarity={d.rarity as any} />
                      <span className="font-tech text-sm font-bold text-gold-200">{num(d.value)} <span className="text-[9px] text-slate-500">CR</span></span>
                    </div>
                  </motion.li>
                ))}
              </ul>
            )}
          </div>

          <div className="panel p-5">
            <SectionTitle title={<span className="flex items-center gap-2"><Trophy size={19} className="text-gold-300" />{t('home.topPlayers')}</span>}
              action={<Link to="/leaderboard" className="text-xs font-semibold text-gold-300 hover:underline">{t('common.viewAll')}</Link>} />
            {top.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-slate-400">{t('leaderboard.empty')}</p> : (
              <ul className="space-y-2">
                {top.map((p) => (
                  <li key={p.id}>
                    <Link to={`/profile/${p.id}`} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 transition hover:border-gold-400/30">
                      <span className={`w-6 text-center font-display text-sm font-black ${p.rank === 1 ? 'text-gold-300' : p.rank === 2 ? 'text-slate-300' : p.rank === 3 ? 'text-amber-600' : 'text-slate-500'}`}>#{p.rank}</span>
                      <Avatar username={p.username} avatar={p.avatar} avatarBg={p.avatarBg} size={34} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-white">{p.username}</div>
                        <div className="text-[11px] text-slate-400">{t('common.level')} {p.level} · {t('leaderboard.collectionScore')}: {num(p.collectionScore)}</div>
                      </div>
                      <span className="font-tech text-sm font-bold text-gold-300">{num(p.score)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Economy notice */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6">
        <div className="gold-border relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#1a1405] via-[#0d0f15] to-[#0d0f15] p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-gold-400/20 blur-3xl" />
          <div className="relative flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gold-400/15 text-gold-300 ring-1 ring-gold-400/30"><Coins size={26} /></div>
            <div className="flex-1">
              <h3 className="font-display text-lg font-bold text-white">{t('home.economyTitle')}</h3>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-300">{t('home.economyText')}</p>
            </div>
            <Link to="/credits"><Button variant="gold">{t('home.economyMore')}<ArrowRight size={16} /></Button></Link>
          </div>
          <div className="relative mt-6 grid gap-3 sm:grid-cols-3">
            {[
              { icon: ShieldCheck, text: t('topup.faq1a') },
              { icon: Gift, text: t('topup.faq3a') },
              { icon: Sparkles, text: t('home.heroBadge') },
            ].map((f, i) => (
              <div key={i} className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-black/25 px-3.5 py-3 text-xs leading-relaxed text-slate-300">
                <f.icon size={15} className="mt-0.5 shrink-0 text-gold-300" />{f.text}
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-white/[0.06] px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 text-center text-xs text-slate-500 sm:flex-row sm:text-left">
          <p>{t('home.footerNote')}</p>
          <p className="font-display tracking-widest text-slate-400">MIRSA<span className="text-gold-400"> CASE</span> © {new Date().getFullYear()}</p>
        </div>
      </footer>
    </div>
  );
}
