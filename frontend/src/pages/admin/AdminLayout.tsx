import { NavLink, Outlet, Link } from 'react-router-dom';
import { ArrowLeft, Boxes, FileText, Flag, Gauge, Images, Megaphone, Package, Settings, Shield, ShieldAlert, Store, Users } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';

const LINKS = [
  { to: '/admin', key: 'admin.overview', icon: Gauge, end: true },
  { to: '/admin/users', key: 'admin.users', icon: Users },
  { to: '/admin/cases', key: 'admin.cases', icon: Boxes },
  { to: '/admin/items', key: 'admin.items', icon: Package },
  { to: '/admin/catalog', key: 'catalog.title', icon: Images },
  { to: '/admin/market', key: 'admin.market', icon: Store },
  { to: '/admin/reports', key: 'admin.reports', icon: Flag },
  { to: '/admin/advertisements', key: 'admin.advertisements', icon: Megaphone },
  { to: '/admin/announcements', key: 'admin.announcements', icon: Megaphone },
  { to: '/admin/settings', key: 'admin.settings', icon: Settings },
  { to: '/admin/logs', key: 'admin.logs', icon: FileText },
  { to: '/admin/security', key: 'admin.security', icon: ShieldAlert },
] as const;

export function AdminLayout() {
  const { t } = useT();
  const user = useApp((s) => s.user);
  if (!user?.isAdmin) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-20 text-center">
        <Shield size={40} className="mx-auto text-gold-300" />
        <p className="text-sm text-slate-300">{t('admin.noAccess')}</p>
        <Link to="/dashboard" className="text-sm font-bold text-gold-300 hover:underline">{t('admin.backToSite')}</Link>
      </div>
    );
  }
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-400/12 text-gold-300 ring-1 ring-gold-400/30"><Shield size={20} /></span>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-wide text-white">{t('admin.title')}</h1>
            <p className="text-xs text-slate-400">{user.username} · {user.adminCode || 'admin'}</p>
          </div>
        </div>
        <Link to="/dashboard" className="flex items-center gap-1.5 text-sm font-semibold text-slate-400 transition hover:text-gold-300"><ArrowLeft size={15} />{t('admin.backToSite')}</Link>
      </div>

      <div className="mb-5 flex gap-1.5 overflow-x-auto rounded-2xl border border-white/[0.07] bg-black/30 p-1.5 no-scrollbar">
        {LINKS.map((l) => (
          <NavLink key={l.to} to={l.to} end={(l as any).end}
            className={({ isActive }) => clsx('flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition',
              isActive ? 'bg-gold-400/15 text-gold-300 shadow-[inset_0_0_0_1px_rgba(247,207,77,0.3)]' : 'text-slate-400 hover:bg-white/5 hover:text-white')}>
            <l.icon size={15} />{t(l.key as any)}
          </NavLink>
        ))}
      </div>

      <Outlet />
    </div>
  );
}
