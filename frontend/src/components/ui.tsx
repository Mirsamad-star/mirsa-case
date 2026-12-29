import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Loader2, AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../i18n';
import { AVATAR_BG_STYLE, AVATAR_GLYPH, RARITY_HEX } from '../lib/constants';
import { initials, num, pct } from '../lib/format';
import type { Rarity } from '../types';

// ---------------- Button ----------------

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'gold' | 'ghost' | 'outline' | 'danger' | 'subtle';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: ReactNode;
};

export function Button({ variant = 'primary', size = 'md', loading, icon, children, className, disabled, ...rest }: BtnProps) {
  const base = 'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400/60 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.97] whitespace-nowrap';
  const sizes = {
    xs: 'px-2.5 py-1.5 text-xs rounded-lg',
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-6 py-3 text-base',
  };
  const variants = {
    primary: 'bg-neon/90 text-ink-950 hover:bg-neon shadow-[0_8px_30px_-12px_rgba(56,189,248,0.8)]',
    gold: 'bg-gradient-to-r from-gold-300 via-gold-400 to-gold-500 text-ink-950 hover:brightness-110 shadow-[0_10px_34px_-12px_rgba(247,207,77,0.9)]',
    ghost: 'text-slate-300 hover:text-white hover:bg-white/5',
    outline: 'border border-white/12 bg-white/[0.03] text-slate-200 hover:border-gold-400/50 hover:text-white',
    danger: 'bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25',
    subtle: 'bg-white/[0.06] text-slate-100 hover:bg-white/[0.1]',
  };
  return (
    <button className={clsx(base, sizes[size], variants[variant], className)} disabled={disabled || loading} {...rest}>
      {loading ? <Loader2 size={16} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}

// ---------------- Surface helpers ----------------

export function Card({ children, className, hover = false }: { children: ReactNode; className?: string; hover?: boolean }) {
  return <div className={clsx('panel', hover && 'card-hover', className)}>{children}</div>;
}

export function SectionTitle({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="font-display text-lg font-bold tracking-wide text-white sm:text-xl">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, icon, action }: { title: string; subtitle?: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          {icon && <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-400/10 text-gold-300 ring-1 ring-gold-400/25">{icon}</div>}
          <h1 className="font-display text-2xl font-extrabold tracking-wide text-white sm:text-3xl">{title}</h1>
        </div>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-slate-400">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <div className={clsx('flex items-center justify-center py-10', className)}>
      <Loader2 className="h-7 w-7 animate-spin text-gold-400" />
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-12 text-center">
      {icon && <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/[0.04] text-gold-300">{icon}</div>}
      <h3 className="font-display text-base font-bold text-white">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-400">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBox({ text, onRetry }: { text: string; onRetry?: () => void }) {
  const { t } = useT();
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-500/25 bg-red-500/[0.06] px-5 py-6 text-center">
      <AlertTriangle className="text-red-400" />
      <p className="text-sm text-red-200">{text}</p>
      {onRetry && <Button size="sm" variant="outline" onClick={onRetry}>{t('common.retry')}</Button>}
    </div>
  );
}

// ---------------- Modal ----------------

export function Modal({ open, onClose, title, children, size = 'md', footer, panelClassName }: {
  open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl'; footer?: ReactNode; panelClassName?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            className={clsx('glass-strong relative w-full rounded-2xl shadow-2xl', widths[size], panelClassName)}
            initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 340, damping: 30 }}
            role="dialog" aria-modal="true"
          >
            {title && (
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
                <h3 className="font-display text-base font-bold text-white">{title}</h3>
                <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white" aria-label="close">
                  <X size={18} />
                </button>
              </div>
            )}
            <div className="max-h-[75vh] overflow-y-auto px-5 py-4 thin-scrollbar">{children}</div>
            {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.07] px-5 py-4">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------------- Confirm dialog ----------------

export function ConfirmDialog({ open, title, text, confirmLabel, cancelLabel, onConfirm, onCancel, danger, loading }: {
  open: boolean; title: string; text?: string; confirmLabel?: string; cancelLabel?: string;
  onConfirm: () => void; onCancel: () => void; danger?: boolean; loading?: boolean;
}) {
  const { t } = useT();
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={(
        <>
          <Button variant="ghost" onClick={onCancel}>{cancelLabel || t('common.cancel')}</Button>
          <Button variant={danger ? 'danger' : 'gold'} loading={loading} onClick={onConfirm}>{confirmLabel || t('common.confirm')}</Button>
        </>
      )}
    >
      {text && <p className="text-sm leading-relaxed text-slate-300">{text}</p>}
    </Modal>
  );
}

// ---------------- Avatar ----------------

export function Avatar({ username, avatar, avatarBg, size = 36, online, className }: {
  username: string; avatar: string; avatarBg: string; size?: number; online?: boolean; className?: string;
}) {
  return (
    <span className={clsx('relative inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold text-white shadow-inner ring-2 ring-white/10', className)}
      style={{ width: size, height: size, background: AVATAR_BG_STYLE[avatarBg] || AVATAR_BG_STYLE.gold, fontSize: size * 0.45 }}
      title={username}
    >
      {avatar?.startsWith('/uploads/') ? <img src={avatar} alt="" className="h-full w-full rounded-full object-cover" /> : <span className="leading-none">{AVATAR_GLYPH[avatar] || initials(username)}</span>}
      {online !== undefined && (
        <span className={clsx('absolute -bottom-0.5 -right-0.5 rounded-full border-2 border-ink-900', online ? 'bg-emerald-400' : 'bg-slate-500')}
          style={{ width: Math.max(9, size * 0.28), height: Math.max(9, size * 0.28) }} />
      )}
    </span>
  );
}

// ---------------- Rarity ----------------

export function RarityBadge({ rarity, className, chance }: { rarity: Rarity; className?: string; chance?: number }) {
  const { t } = useT();
  const color = RARITY_HEX[rarity] || '#888';
  return (
    <span className={clsx('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide', className)}
      style={{ color, background: `${color}1a`, border: `1px solid ${color}40` }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {t(`rarity.${rarity}` as any)}{chance !== undefined ? ` · ${pct(chance)}` : ''}
    </span>
  );
}

export function CreditValue({ value, className, plus }: { value: number; className?: string; plus?: boolean }) {
  return (
    <span className={clsx('inline-flex items-center gap-1 font-tech font-bold tabular-nums', className)}>
      {plus && value > 0 ? '+' : ''}{num(value)}
      <span className="text-[0.7em] font-semibold uppercase tracking-wider opacity-70">CR</span>
    </span>
  );
}

// ---------------- Tabs / Pagination ----------------

export function Tabs<T extends string>({ tabs, value, onChange, className }: {
  tabs: { value: T; label: ReactNode; count?: number }[]; value: T; onChange: (v: T) => void; className?: string;
}) {
  return (
    <div className={clsx('inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-white/[0.07] bg-black/30 p-1 no-scrollbar', className)}>
      {tabs.map((tab) => (
        <button key={tab.value} onClick={() => onChange(tab.value)}
          className={clsx('whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-semibold transition',
            value === tab.value ? 'bg-gold-400/15 text-gold-300 shadow-[inset_0_0_0_1px_rgba(247,207,77,0.3)]' : 'text-slate-400 hover:text-white')}>
          {tab.label}
          {tab.count !== undefined && <span className="ml-1.5 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Pagination({ page, limit, total, onPage }: { page: number; limit: number; total: number; onPage: (p: number) => void }) {
  const { t } = useT();
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  const from = (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-slate-400">{from}–{to} / {num(total)}</p>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)} icon={<ChevronLeft size={15} />}>{t('common.prev')}</Button>
        <span className="min-w-[70px] text-center font-tech text-sm font-bold text-slate-300">{page} / {pages}</span>
        <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>{t('common.next')}<ChevronRight size={15} /></Button>
      </div>
    </div>
  );
}

export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={clsx('block', className)}>
      <span className="label">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-400">{error}</span>}
    </label>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('animate-pulse rounded-xl bg-white/[0.05]', className)} />;
}

export function StatusPill({ tone, children }: { tone: 'green' | 'red' | 'amber' | 'blue' | 'slate' | 'violet'; children: ReactNode }) {
  const tones: Record<string, string> = {
    green: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
    red: 'bg-red-500/12 text-red-300 border-red-500/30',
    amber: 'bg-amber-500/12 text-amber-300 border-amber-500/30',
    blue: 'bg-sky-500/12 text-sky-300 border-sky-500/30',
    violet: 'bg-violet-500/12 text-violet-300 border-violet-500/30',
    slate: 'bg-slate-500/12 text-slate-300 border-slate-500/30',
  };
  return <span className={clsx('inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide', tones[tone])}>{children}</span>;
}
