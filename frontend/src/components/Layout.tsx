import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, animate, motion, useMotionValue } from 'framer-motion';
import clsx from 'clsx';
import {
  Bell, Box, Boxes, ChevronDown, Coins, Gauge, Gift, Globe, Home, Info, LayoutDashboard, LogOut, Medal,
  Menu, MessageCircle, Package, Repeat, Settings, Shield, ShoppingCart, Store, Trophy, User, X, CheckCircle2, AlertTriangle, Sparkles, Megaphone,
} from 'lucide-react';
import { useT, LANGS, type Lang } from '../i18n';
import { useApp } from '../store/app';
import { connectRealtime, disconnectRealtime } from '../lib/realtime';
import { authApi } from '../lib/authApi';
import { Avatar, Button, Modal } from './ui';
import { num } from '../lib/format';
import { sfx } from '../lib/sound';

export function Logo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dims = { sm: 'text-base', md: 'text-lg', lg: 'text-2xl sm:text-3xl' }[size];
  return (
    <Link to="/" className="group inline-flex items-center gap-2.5">
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-gold-300 via-gold-500 to-gold-600 shadow-[0_8px_26px_-8px_rgba(247,207,77,0.9)] transition-transform group-hover:rotate-6">
        <Box size={19} className="text-ink-950" strokeWidth={2.4} />
      </span>
      <span className={clsx('font-display font-black tracking-[0.14em] text-white', dims)}>
        MIRSA<span className="gold-text"> CASE</span>
      </span>
    </Link>
  );
}

export function LangSelect({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);
  const current = LANGS.find((l) => l.code === lang) || LANGS[0];
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((v) => !v)} className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-xs font-bold text-slate-200 transition hover:border-gold-400/40" aria-label="language">
        <Globe size={15} className="text-gold-300" />
        {compact ? current.short : current.label}
        <ChevronDown size={13} className={clsx('transition', open && 'rotate-180')} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className="glass-strong absolute right-0 z-50 mt-2 w-40 overflow-hidden rounded-xl p-1 shadow-2xl">
            {LANGS.map((l) => (
              <button key={l.code} onClick={() => { setLang(l.code as Lang); setOpen(false); }}
                className={clsx('flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition', l.code === lang ? 'bg-gold-400/15 text-gold-300' : 'text-slate-300 hover:bg-white/5')}>
                {l.label}
                <span className="font-display text-[10px] font-bold opacity-70">{l.short}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const mv = useMotionValue(value);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const controls = animate(mv, value, { duration: 0.6, ease: 'easeOut' });
    const unsub = mv.on('change', (v) => { if (ref.current) ref.current.textContent = num(v); });
    return () => { controls.stop(); unsub(); };
  }, [value, mv]);
  return <span ref={ref} className={clsx('tabular-nums', className)}>{num(value)}</span>;
}

function useClickOutside(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fn = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, [onClose]);
  return ref;
}

export function AppLayout() {
  const { t } = useT();
  const user = useApp((s) => s.user);
  const unread = useApp((s) => s.unread);
  const toasts = useApp((s) => s.toasts);
  const dismissToast = useApp((s) => s.dismissToast);
  const logout = useApp((s) => s.logout);
  const tutorialOpen = useApp((s) => s.tutorialOpen);
  const closeTutorial = useApp((s) => s.closeTutorial);
  const refreshUser = useApp((s) => s.refreshUser);
  const navigate = useNavigate();
  const location = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useClickOutside(() => setProfileOpen(false));

  useEffect(() => {
    if (user) connectRealtime();
    return () => { disconnectRealtime(); };
  }, [user?.id]);

  useEffect(() => { setDrawer(false); setProfileOpen(false); }, [location.pathname]);

  if (!user) return null;

  const nav = [
    { to: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
    { to: '/cases', label: t('nav.cases'), icon: Boxes },
    { to: '/inventory', label: t('nav.inventory'), icon: Package },
    { to: '/market', label: t('nav.market'), icon: ShoppingCart },
    { to: '/bot', label: t('nav.bot'), icon: Store },
    { to: '/trades', label: t('nav.trades'), icon: Repeat },
  ];
  const social = [
    { to: '/leaderboard', label: t('nav.leaderboard'), icon: Trophy },
    { to: '/chat', label: t('nav.chat'), icon: MessageCircle },
    { to: '/notifications', label: t('nav.notifications'), icon: Bell, badge: unread },
  ];
  const account: { to: string; label: string; icon: any; end?: boolean }[] = [
    { to: '/credits', label: t('nav.topup'), icon: Info },
    { to: `/profile/${user.id}`, label: t('nav.profile'), icon: User },
    { to: '/settings', label: t('nav.settings'), icon: Settings },
  ];
  if (user.isAdmin) {
    account.push({ to: '/admin', label: t('nav.admin'), icon: Shield, end: true });
    account.push({ to: '/admin/advertisements', label: t('nav.advertisements'), icon: Megaphone });
  }

  const NavBlock = ({ items }: { items: { to: string; label: string; icon: any; badge?: number; end?: boolean }[] }) => (
    <div className="space-y-1">
      {items.map((item) => (
        <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => clsx('nav-item', (isActive || (item.to !== '/' && item.to !== '/admin' && location.pathname.startsWith(item.to + '/'))) && 'active')}>
          <item.icon size={17} />
          <span className="flex-1">{item.label}</span>
          {!!item.badge && <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{item.badge > 99 ? '99+' : item.badge}</span>}
        </NavLink>
      ))}
    </div>
  );

  const sidebarInner = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pb-5 pt-5">
        <Logo />
        <button className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 lg:hidden" onClick={() => setDrawer(false)} aria-label="close menu"><X size={18} /></button>
      </div>
      <div className="flex-1 space-y-6 overflow-y-auto px-3 pb-4 thin-scrollbar">
        <NavBlock items={nav} />
        <div>
          <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">{t('chat.findFriends')}</p>
          <NavBlock items={social} />
        </div>
        <div>
          <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">{t('nav.profile')}</p>
          <NavBlock items={account} />
        </div>
      </div>
      <div className="border-t border-white/[0.06] p-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.03] p-3">
          <Avatar username={user.username} avatar={user.avatar} avatarBg={user.avatarBg} size={38} online />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold text-white">{user.username}</div>
            <div className="text-[11px] text-gold-300">{t('common.level')} {user.level} · {num(user.xp)} XP</div>
          </div>
          <button onClick={async () => { await logout(); navigate('/'); }} className="rounded-lg p-2 text-slate-400 transition hover:bg-red-500/15 hover:text-red-300" title={t('nav.logout')} aria-label={t('nav.logout')}>
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="app-bg relative min-h-screen">
      <div className="pointer-events-none fixed inset-0 grid-overlay" />

      {/* Desktop sidebar */}
      <aside className="glass fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-white/[0.06] lg:block">
        {sidebarInner}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {drawer && (
          <>
            <motion.div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.aside className="glass-strong fixed inset-y-0 left-0 z-[61] w-[280px] max-w-[82vw] border-r border-white/10 lg:hidden"
              initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: 'spring', stiffness: 320, damping: 32 }}>
              {sidebarInner}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="relative lg:pl-64">
        {/* Top bar */}
        <header className="glass sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-white/[0.06] px-3 sm:gap-3 sm:px-5">
          <button className="rounded-xl border border-white/10 bg-white/[0.03] p-2 text-slate-200 lg:hidden" onClick={() => setDrawer(true)} aria-label="menu">
            <Menu size={18} />
          </button>
          <div className="hidden min-w-0 flex-1 items-center gap-2 sm:flex">
            <span className="chip"><Sparkles size={12} className="text-gold-300" />{t('app.tagline')}</span>
          </div>
          <div className="flex flex-1 items-center justify-end gap-2 sm:flex-none">
            {/* Balance HUD */}
            <Link to="/credits" className="group flex items-center gap-2 rounded-xl border border-gold-400/30 bg-gradient-to-r from-gold-400/15 to-transparent px-3 py-2 transition hover:border-gold-400/60" title={t('dashboard.balance')}>
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gold-400/20 text-gold-300"><Coins size={14} /></span>
              <AnimatedNumber value={user.credits} className="font-tech text-base font-extrabold leading-none text-gold-200" />
              <span className="hidden text-[10px] font-bold uppercase tracking-wider text-gold-300/70 sm:inline">CR</span>
            </Link>
            <LangSelect compact />
            <Link to="/notifications" className="relative rounded-xl border border-white/10 bg-white/[0.03] p-2 text-slate-200 transition hover:border-gold-400/40" aria-label={t('nav.notifications')}>
              <Bell size={17} />
              {unread > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">{unread > 99 ? '99+' : unread}</span>}
            </Link>
            {/* Profile menu */}
            <div className="relative" ref={profileRef}>
              <button onClick={() => setProfileOpen((v) => !v)} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-1 pr-2 transition hover:border-gold-400/40" aria-label="profile menu">
                <Avatar username={user.username} avatar={user.avatar} avatarBg={user.avatarBg} size={30} online />
                <ChevronDown size={13} className={clsx('text-slate-400 transition', profileOpen && 'rotate-180')} />
              </button>
              <AnimatePresence>
                {profileOpen && (
                  <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="glass-strong absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-xl p-1.5 shadow-2xl">
                    <div className="px-3 py-2">
                      <div className="truncate text-sm font-bold text-white">{user.username}</div>
                      <div className="truncate text-xs text-slate-400">{user.email}</div>
                    </div>
                    <div className="my-1 h-px bg-white/[0.07]" />
                    <Link to={`/profile/${user.id}`} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-white/5"><User size={15} />{t('nav.profile')}</Link>
                    <Link to="/settings" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-200 hover:bg-white/5"><Settings size={15} />{t('nav.settings')}</Link>
                    {user.isAdmin && <Link to="/admin" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-gold-300 hover:bg-gold-400/10"><Shield size={15} />{t('nav.admin')}</Link>}
                    <button onClick={async () => { await logout(); navigate('/'); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-300 hover:bg-red-500/10"><LogOut size={15} />{t('nav.logout')}</button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Main */}
        <main className="mx-auto w-full max-w-[1440px] px-3 pb-28 pt-5 sm:px-5 lg:pb-10">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="glass-strong fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around border-t border-white/10 px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
        {[
          { to: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
          { to: '/cases', label: t('nav.cases'), icon: Boxes },
          { to: '/inventory', label: t('nav.inventory'), icon: Package },
          { to: '/market', label: t('nav.market'), icon: ShoppingCart },
          { to: '/chat', label: t('nav.chat'), icon: MessageCircle },
        ].map((item) => {
          const active = location.pathname === item.to || location.pathname.startsWith(item.to + '/');
          return (
            <Link key={item.to} to={item.to} className={clsx('flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[10px] font-semibold transition', active ? 'text-gold-300' : 'text-slate-400')}>
              <item.icon size={19} />
              {item.label}
            </Link>
          );
        })}
        <button onClick={() => setDrawer(true)} className="flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[10px] font-semibold text-slate-400">
          <Gauge size={19} />{t('nav.menu')}
        </button>
      </nav>

      {/* Toasts */}
      <div className="pointer-events-none fixed bottom-20 right-3 z-[120] flex w-[min(360px,calc(100vw-24px))] flex-col gap-2 sm:bottom-5 sm:right-5">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div key={toast.id} layout initial={{ opacity: 0, x: 30, scale: 0.96 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 30, scale: 0.96 }}
              className={clsx('pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm shadow-2xl backdrop-blur-xl',
                toast.kind === 'success' && 'border-emerald-500/30 bg-emerald-950/80 text-emerald-100',
                toast.kind === 'error' && 'border-red-500/30 bg-red-950/85 text-red-100',
                toast.kind === 'gold' && 'border-gold-400/40 bg-[#1a1505]/92 text-gold-100',
                toast.kind === 'info' && 'border-white/10 bg-ink-800/92 text-slate-100')}>
              {toast.kind === 'success' ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-400" />
                : toast.kind === 'error' ? <AlertTriangle size={17} className="mt-0.5 shrink-0 text-red-400" />
                  : toast.kind === 'gold' ? <Gift size={17} className="mt-0.5 shrink-0 text-gold-300" />
                    : <Info size={17} className="mt-0.5 shrink-0 text-sky-300" />}
              <span className="flex-1 leading-snug">{toast.text}</span>
              <button onClick={() => dismissToast(toast.id)} className="rounded p-0.5 opacity-60 hover:opacity-100" aria-label="dismiss"><X size={14} /></button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Tutorial */}
      <TutorialModal open={tutorialOpen} onClose={() => closeTutorial()} onFinish={async () => { closeTutorial(); try { await authApi.completeTutorial(); refreshUser(); } catch { /* ignore */ } }} />
    </div>
  );
}

function TutorialModal({ open, onClose, onFinish }: { open: boolean; onClose: () => void; onFinish: () => void }) {
  const { t } = useT();
  const [step, setStep] = useState(0);
  useEffect(() => { if (open) setStep(0); }, [open]);
  const steps = [
    { title: t('tutorial.welcomeTitle'), text: t('tutorial.welcomeText'), icon: '👋' },
    { title: t('tutorial.1t'), text: t('tutorial.1d'), icon: '🎁' },
    { title: t('tutorial.2t'), text: t('tutorial.2d'), icon: '📦' },
    { title: t('tutorial.3t'), text: t('tutorial.3d'), icon: '🧤' },
    { title: t('tutorial.4t'), text: t('tutorial.4d'), icon: '🏆' },
  ];
  const s = steps[step];
  const last = step === steps.length - 1;
  return (
    <Modal open={open} onClose={onClose} size="md"
      footer={(
        <>
          <button onClick={onClose} className="mr-auto text-xs font-semibold text-slate-500 hover:text-slate-300">{t('common.skip')}</button>
          {step > 0 && <Button variant="ghost" size="sm" onClick={() => setStep((v) => v - 1)}>{t('tutorial.back')}</Button>}
          {last
            ? <Button variant="gold" size="sm" onClick={onFinish}>{t('tutorial.finish')}</Button>
            : <Button variant="gold" size="sm" onClick={() => setStep((v) => v + 1)}>{t('tutorial.next')}</Button>}
        </>
      )}
    >
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-gold-400/25 to-gold-600/5 text-4xl ring-1 ring-gold-400/30">{s.icon}</div>
        <h3 className="font-display text-xl font-bold text-white">{s.title}</h3>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-300">{s.text}</p>
        <div className="mt-5 flex items-center justify-center gap-1.5">
          {steps.map((_, i) => <span key={i} className={clsx('h-1.5 rounded-full transition-all', i === step ? 'w-7 bg-gold-400' : 'w-3 bg-white/15')} />)}
        </div>
        <div className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t('tutorial.step', { n: step + 1, total: steps.length })}</div>
      </div>
    </Modal>
  );
}

// Minimal public header for landing/auth/credits pages.
export function GuestLayout() {
  const { t } = useT();
  const user = useApp((s) => s.user);
  return (
    <div className="app-bg relative min-h-screen">
      <div className="pointer-events-none fixed inset-0 grid-overlay" />
      <header className="relative z-20 mx-auto flex h-18 max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          <LangSelect compact />
          {user ? (
            <Link to="/dashboard"><Button variant="gold" size="sm">{t('nav.dashboard')}</Button></Link>
          ) : (
            <>
              <Link to="/login" className="hidden sm:block"><Button variant="ghost" size="sm">{t('nav.login')}</Button></Link>
              <Link to="/register"><Button variant="gold" size="sm">{t('nav.register')}</Button></Link>
            </>
          )}
        </div>
      </header>
      <Outlet />
    </div>
  );
}
