import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Database, Download, FileJson, Image as ImageIcon, RefreshCw, Upload } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { get, post } from '../../lib/api';
import { useErr } from '../../lib/useError';
import { num } from '../../lib/format';
import { CATEGORIES, RARITIES, RARITY_HEX } from '../../lib/constants';
import { Button, ErrorBox, SectionTitle, Skeleton } from '../../components/ui';

interface Health {
  total: number; withImage: number; missingImage: number; withModel: number; externalImages: number; inactive: number;
  byCategory: Record<string, { total: number; withImage: number }>;
  byRarity: Record<string, number>;
  duplicates: { name: string; quality: string; count: number }[];
  brokenLocalImages: { id: number; name: string; imageUrl: string }[];
}
interface Report {
  total: number; created: number; updated: number; wouldCreate?: number; dryRun: boolean;
  skippedDuplicates: { index?: number; name: string; reason: string }[];
  invalid: { index: number; name: string; issues: string[] }[];
  invalidImages: { index: number; name: string; imageUrl: string }[];
}

const EXAMPLE = `{
  "items": [
    {
      "name": "AK-47 | Custom Skin",
      "category": "rifle",
      "rarity": "covert",
      "quality": "Factory New",
      "collection": "My Collection",
      "description": "Original description.",
      "baseValue": 1200,
      "color": "#eb4b4b",
      "imageUrl": "https://example.com/licensed-image.png"
    }
  ]
}`;

export function AdminCatalog() {
  const { t } = useT();
  const errText = useErr();
  const toast = useApp((s) => s.toast);
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState('');
  const [json, setJson] = useState('');
  const [updateExisting, setUpdateExisting] = useState(false);
  const [dryRun, setDryRun] = useState(false);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [fileError, setFileError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError('');
    try { setHealth(await get<Health>('/api/admin/catalog/health')); } catch { setError('SERVER_ERROR'); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function onFile(file: File | null) {
    setFileError('');
    if (!file) return;
    if (file.size > 3.5 * 1024 * 1024) { setFileError(t('errors.PAYLOAD_TOO_LARGE')); return; }
    const text = await file.text();
    setJson(text);
  }

  async function runImport() {
    setReport(null);
    let parsed: any;
    try { parsed = JSON.parse(json); } catch { toast(t('errors.INVALID_JSON'), 'error'); return; }
    const items = Array.isArray(parsed) ? parsed : parsed?.items;
    if (!Array.isArray(items) || items.length === 0) { toast(t('catalog.needItems'), 'error'); return; }
    setBusy(true);
    try {
      const res = await post<{ report: Report; health?: Health }>('/api/admin/catalog/import', { items, updateExisting, dryRun });
      setReport(res.report);
      if (res.health) setHealth(res.health); else load();
      toast(t('catalog.imported'), 'success');
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(false); }
  }

  const cards = health ? [
    { label: t('catalog.total'), value: health.total, icon: Database, tone: 'text-sky-300' },
    { label: t('catalog.withImage'), value: health.withImage, icon: ImageIcon, tone: 'text-emerald-300' },
    { label: t('catalog.missingImage'), value: health.missingImage, icon: ImageIcon, tone: health.missingImage ? 'text-amber-300' : 'text-slate-400' },
    { label: t('catalog.withModel'), value: health.withModel, icon: FileJson, tone: 'text-violet-300' },
    { label: t('catalog.external'), value: health.externalImages, icon: ImageIcon, tone: 'text-sky-300' },
    { label: t('catalog.inactive'), value: health.inactive, icon: AlertTriangle, tone: 'text-slate-400' },
    { label: t('catalog.duplicates'), value: health.duplicates.length, icon: AlertTriangle, tone: health.duplicates.length ? 'text-red-300' : 'text-emerald-300' },
    { label: t('catalog.brokenImages'), value: health.brokenLocalImages.length, icon: AlertTriangle, tone: health.brokenLocalImages.length ? 'text-red-300' : 'text-emerald-300' },
  ] : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-white">{t('catalog.title')}</h2>
          <p className="text-sm text-slate-400">{t('catalog.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <a href="/api/admin/catalog/export" download><Button variant="outline" size="sm" icon={<Download size={15} />}>{t('catalog.export')}</Button></a>
          <Button variant="outline" size="sm" onClick={load} icon={<RefreshCw size={15} />}>{t('common.retry')}</Button>
        </div>
      </div>

      {error && <ErrorBox text={t('errors.SERVER_ERROR')} onRetry={load} />}

      {/* Health */}
      <div className="panel p-5">
        <SectionTitle title={t('catalog.health')} action={<Link to="/admin/items" className="text-xs font-semibold text-gold-300 hover:underline">{t('admin.items')}</Link>} />
        {!health ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div> : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {cards.map((c) => (
                <div key={c.label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
                  <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{c.label}</span><c.icon size={14} className={c.tone} /></div>
                  <div className="mt-1.5 font-tech text-2xl font-black leading-none text-white">{num(c.value)}</div>
                </div>
              ))}
            </div>

            {health.duplicates.length === 0 && health.brokenLocalImages.length === 0 ? (
              <p className="mt-4 flex items-center gap-2 text-sm text-emerald-300"><CheckCircle2 size={16} />{t('catalog.allGood')}</p>
            ) : (
              <div className="mt-4 grid gap-3 lg:grid-cols-2">
                {health.duplicates.length > 0 && (
                  <div className="rounded-xl border border-red-500/25 bg-red-500/[0.05] p-3.5">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-red-300">{t('catalog.duplicates')} ({health.duplicates.length})</p>
                    <ul className="max-h-36 space-y-1 overflow-y-auto pr-1 text-xs text-slate-300 thin-scrollbar">
                      {health.duplicates.map((d, i) => <li key={i} className="flex justify-between gap-2"><span className="truncate">{d.name}</span><span className="shrink-0 text-slate-500">{d.quality} · ×{d.count}</span></li>)}
                    </ul>
                  </div>
                )}
                {health.brokenLocalImages.length > 0 && (
                  <div className="rounded-xl border border-red-500/25 bg-red-500/[0.05] p-3.5">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-red-300">{t('catalog.brokenImages')} ({health.brokenLocalImages.length})</p>
                    <ul className="max-h-36 space-y-1 overflow-y-auto pr-1 text-xs text-slate-300 thin-scrollbar">
                      {health.brokenLocalImages.map((b) => <li key={b.id} className="flex justify-between gap-2"><span className="truncate">{b.name}</span><span className="shrink-0 font-mono text-[10px] text-slate-500">{b.imageUrl}</span></li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
              <div>
                <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">{t('catalog.byCategory')}</p>
                <div className="overflow-hidden rounded-xl border border-white/[0.06]">
                  <table className="table-base">
                    <tbody>
                      {CATEGORIES.map((c) => {
                        const row = health.byCategory[c] || { total: 0, withImage: 0 };
                        const pct = row.total ? Math.round((row.withImage / row.total) * 100) : 0;
                        return (
                          <tr key={c}>
                            <td className="text-xs font-semibold text-slate-200">{t(`category.${c}` as any)}</td>
                            <td className="w-24 text-right font-tech text-xs text-slate-300">{num(row.total)}</td>
                            <td className="w-40">
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full rounded-full bg-emerald-400/80" style={{ width: `${pct}%` }} /></div>
                                <span className="w-16 text-right font-tech text-[10px] text-slate-400">{row.withImage}/{row.total}</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              <div>
                <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">{t('catalog.byRarity')}</p>
                <div className="space-y-2">
                  {RARITIES.map((r) => {
                    const n = health.byRarity[r] || 0;
                    const max = Math.max(1, ...RARITIES.map((x) => health.byRarity[x] || 0));
                    return (
                      <div key={r} className="flex items-center gap-2.5">
                        <span className="w-28 shrink-0 text-[11px] font-bold" style={{ color: RARITY_HEX[r] }}>{t(`rarity.${r}` as any)}</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full rounded-full" style={{ width: `${(n / max) * 100}%`, background: RARITY_HEX[r] }} /></div>
                        <span className="w-10 text-right font-tech text-[11px] text-slate-300">{num(n)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Import */}
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="panel p-5">
          <SectionTitle title={<span className="flex items-center gap-2"><Upload size={17} className="text-gold-300" />{t('catalog.importTitle')}</span>} />
          <p className="mb-3 text-xs leading-relaxed text-slate-400">{t('catalog.importHint')}</p>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { onFile(e.target.files?.[0] || null); e.target.value = ''; }} />
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} icon={<FileJson size={14} />}>{t('catalog.chooseFile')}</Button>
            <Button variant="ghost" size="sm" onClick={() => setJson(EXAMPLE)}>{t('common.example')}</Button>
            {json && <Button variant="ghost" size="sm" onClick={() => { setJson(''); setReport(null); setFileError(''); }}>{t('common.clear')}</Button>}
          </div>
          {fileError && <p className="mb-2 text-xs text-red-300">{fileError}</p>}
          <textarea className="input h-56 resize-y font-mono text-[11px] leading-relaxed" placeholder={t('catalog.pasteJson')} value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} />
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-200"><input type="checkbox" className="h-4 w-4 accent-gold-400" checked={updateExisting} onChange={(e) => setUpdateExisting(e.target.checked)} />{t('catalog.updateExisting')}</label>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-200"><input type="checkbox" className="h-4 w-4 accent-gold-400" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} />{t('catalog.dryRun')}</label>
            <Button variant="gold" size="sm" className="ml-auto" loading={busy} disabled={!json.trim()} onClick={runImport} icon={<Upload size={14} />}>{t('catalog.importBtn')}</Button>
          </div>
        </div>

        <div className="panel p-5">
          <SectionTitle title={t('catalog.report')} />
          {!report ? (
            <div className="rounded-xl border border-dashed border-white/10 px-4 py-10 text-center text-sm text-slate-500">{t('report.empty')}</div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  [t('catalog.created'), report.created, 'text-emerald-300'],
                  [t('catalog.updated'), report.updated, 'text-sky-300'],
                  [t('catalog.skipped'), report.skippedDuplicates.length, 'text-amber-300'],
                  [t('catalog.invalid'), report.invalid.length + report.invalidImages.length, 'text-red-300'],
                ].map(([l, v, tone]) => (
                  <div key={String(l)} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500">{l}</div>
                    <div className={clsx('font-tech text-xl font-black', tone)}>{num(Number(v))}</div>
                  </div>
                ))}
              </div>
              {report.dryRun && <p className="rounded-lg border border-sky-400/25 bg-sky-400/[0.07] px-3 py-2 text-xs text-sky-200">{t('catalog.dryRun')}{report.wouldCreate !== undefined ? ` · ${t('catalog.created')}: ${report.wouldCreate}` : ''}</p>}
              {report.skippedDuplicates.length > 0 && (
                <div>
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">{t('catalog.skipped')} ({report.skippedDuplicates.length})</p>
                  <ul className="max-h-28 space-y-1 overflow-y-auto pr-1 text-xs text-slate-300 thin-scrollbar">
                    {report.skippedDuplicates.slice(0, 40).map((d, i) => <li key={i} className="flex justify-between gap-2"><span className="truncate">{d.name}</span><span className="shrink-0 text-[10px] text-slate-500">{d.reason}</span></li>)}
                  </ul>
                </div>
              )}
              {report.invalid.length > 0 && (
                <div>
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-red-300">{t('catalog.invalid')} ({report.invalid.length})</p>
                  <ul className="max-h-28 space-y-1 overflow-y-auto pr-1 text-xs text-slate-300 thin-scrollbar">
                    {report.invalid.slice(0, 40).map((d, i) => <li key={i} className="flex justify-between gap-2"><span className="truncate">#{d.index + 1} {d.name}</span><span className="shrink-0 font-mono text-[10px] text-red-300">{d.issues.join(', ')}</span></li>)}
                  </ul>
                </div>
              )}
              {report.invalidImages.length > 0 && (
                <div>
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-red-300">{t('catalog.invalidImages')} ({report.invalidImages.length})</p>
                  <ul className="max-h-28 space-y-1 overflow-y-auto pr-1 text-xs text-slate-300 thin-scrollbar">
                    {report.invalidImages.slice(0, 40).map((d, i) => <li key={i} className="flex justify-between gap-2"><span className="shrink-0 truncate">{d.name}</span><span className="truncate font-mono text-[10px] text-slate-500">{d.imageUrl}</span></li>)}
                  </ul>
                  <p className="mt-1 text-[10px] text-slate-500">{t('catalog.invalidImagesHint')}</p>
                </div>
              )}
            </div>
          )}
          <p className="mt-4 text-[11px] leading-relaxed text-slate-500">{t('catalog.uploadHint')}</p>
        </div>
      </div>
    </div>
  );
}
