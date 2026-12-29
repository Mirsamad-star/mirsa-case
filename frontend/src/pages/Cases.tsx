import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Boxes, Lock, Sparkles } from 'lucide-react';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { get } from '../lib/api';
import { num, pct } from '../lib/format';
import { RARITY_HEX, RARITIES } from '../lib/constants';
import type { CaseInfo, Rarity } from '../types';
import { CaseArt } from '../components/CaseArt';
import { Button, ErrorBox, PageHeader, RarityBadge, Skeleton } from '../components/ui';

export function CasesPage() {
  const { t } = useT();
  const user = useApp((s) => s.user);
  const quality = user?.quality || 'high';
  const [cases, setCases] = useState<CaseInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true); setError('');
    get<{ items: CaseInfo[] }>('/api/cases')
      .then((r) => setCases(r.items))
      .catch(() => setError('SERVER_ERROR'))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  return (
    <div>
      <PageHeader title={t('cases.title')} subtitle={t('cases.subtitle')} icon={<Boxes size={20} />} />
      {error && <ErrorBox text={t('errors.SERVER_ERROR')} onRetry={load} />}
      {loading && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-96" />)}
        </div>
      )}
      {!loading && !error && (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {cases.map((c, i) => {
            const affordable = (user?.credits ?? 0) >= c.price;
            const featured = i === 0;
            return (
              <motion.div key={c.id} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                className="group relative flex flex-col overflow-hidden rounded-3xl border border-white/[0.08] transition-all duration-300 hover:-translate-y-1 hover:border-gold-400/40"
                style={{ background: `linear-gradient(165deg, ${c.bgFrom} 0%, ${c.bgTo} 55%, #0a0c12 100%)` }}>
                <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full opacity-40 blur-3xl transition-opacity group-hover:opacity-70" style={{ background: c.glowColor }} />
                <div className="relative flex items-start justify-between gap-3 p-5 pb-0">
                  <div>
                    <span className="chip text-[10px] font-bold uppercase tracking-wider" style={{ color: c.glowColor, borderColor: `${c.glowColor}55`, background: `${c.glowColor}14` }}>{t('cases.itemsInPool', { n: c.poolCount || 0 })}</span>
                    <h3 className="mt-3 font-display text-xl font-black leading-tight text-white">{t(`case.${c.slug}.name` as any)}</h3>
                    <p className="mt-1.5 max-w-[240px] text-[13px] leading-relaxed text-slate-300/85">{t(`case.${c.slug}.desc` as any)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-tech text-2xl font-black leading-none text-white">{num(c.price)}</div>
                    <div className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-gold-300/80">CR</div>
                  </div>
                </div>

                <div className="case-stage my-2 px-4" style={{ '--glow': c.glowColor } as React.CSSProperties}>
                  <CaseArt base={c.baseColor} glow={c.glowColor} uid={`list-${c.id}`} className={`h-52 w-full max-w-[330px] transition-transform duration-500${featured ? ' animate-float' : ' group-hover:scale-105'}`} />
                </div>

                <div className="relative mt-auto space-y-3 p-5 pt-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(c.highlights || []).slice(0, 4).map((h) => (
                      <span key={h.id} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ color: RARITY_HEX[h.rarity], background: `${RARITY_HEX[h.rarity]}14`, border: `1px solid ${RARITY_HEX[h.rarity]}33` }} title={h.name}>
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: RARITY_HEX[h.rarity] }} />{h.name.split('|')[0].trim()}
                      </span>
                    ))}
                  </div>
                  <Link to={`/cases/${c.slug}`} className="block">
                    <Button variant={affordable ? 'gold' : 'outline'} className="w-full" size="md" icon={affordable ? <Sparkles size={17} /> : <Lock size={15} />}>
                      {t('cases.openFor', { price: num(c.price) })}<ArrowRight size={16} />
                    </Button>
                  </Link>
                </div>
                <div className="h-1 w-full" style={{ background: `linear-gradient(90deg, transparent, ${c.glowColor}, transparent)` }} />
              </motion.div>
            );
          })}
        </div>
      )}

      <div className="glass mt-8 flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {RARITIES.map((r: Rarity) => <RarityBadge key={r} rarity={r} />)}
        </div>
        <p className="max-w-xl text-xs leading-relaxed text-slate-400">{t('cases.fairNote')}</p>
      </div>
      <p className="mt-3 text-center text-[11px] text-slate-600">{pct(0.9)} RTP · virtual credits only</p>
    </div>
  );
}
