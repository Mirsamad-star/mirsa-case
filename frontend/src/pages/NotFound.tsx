import { Link } from 'react-router-dom';
import { Home, Ghost } from 'lucide-react';
import { useT } from '../i18n';
import { Button } from '../components/ui';

export function NotFoundPage() {
  const { t } = useT();
  return (
    <div className="app-bg relative flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <div className="pointer-events-none absolute inset-0 grid-overlay" />
      <div className="relative">
        <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-gold-400/12 text-gold-300 ring-1 ring-gold-400/30"><Ghost size={36} /></div>
        <div className="gold-text font-display text-7xl font-black tracking-widest">404</div>
        <h1 className="mt-3 font-display text-xl font-bold text-white">{t('notFound.title')}</h1>
        <p className="mt-2 max-w-sm text-sm text-slate-400">{t('notFound.text')}</p>
        <Link to="/" className="mt-6 inline-block"><Button variant="gold" icon={<Home size={16} />}>{t('notFound.home')}</Button></Link>
      </div>
    </div>
  );
}
