import { useCallback, useEffect, useState } from 'react';
import { Boxes, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { del, get, patch, post, put, qs } from '../../lib/api';
import { useErr } from '../../lib/useError';
import { num } from '../../lib/format';
import { RARITY_HEX } from '../../lib/constants';
import { Button, ConfirmDialog, ErrorBox, Modal, Skeleton } from '../../components/ui';

interface AdminCase {
  id: number; slug: string; price: number; sortOrder: number; active: boolean; animation: string;
  baseColor: string; glowColor: string; bgFrom: string; bgTo: string; poolCount: number; openings: number;
}
interface PoolItem { itemId: number; weight: number; probability?: number; name: string; rarity: string; category: string; baseValue: number; color: string }
interface CatalogItem { id: number; name: string; rarity: string; category: string; baseValue: number; color: string }

const ANIMATIONS = ['burst', 'cascade', 'shockwave'];

export function AdminCases() {
  const { t, lang } = useT();
  const toast = useApp((s) => s.toast);
  const [items, setItems] = useState<AdminCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [edits, setEdits] = useState<Record<number, { price: string; animation: string; glowColor: string; sortOrder: string; active: boolean }>>({});
  const [busy, setBusy] = useState<number | string>('');
  const [poolCase, setPoolCase] = useState<AdminCase | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [delCase, setDelCase] = useState<AdminCase | null>(null);
  const [form, setForm] = useState({ slug: '', price: '500', glowColor: '#f7cf4d', baseColor: '#1f2937', animation: 'burst', sortOrder: '50' });

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await get<{ items: AdminCase[] }>('/api/admin/cases');
      setItems(res.items);
      setEdits(Object.fromEntries(res.items.map((c) => [c.id, { price: String(c.price), animation: c.animation, glowColor: c.glowColor, sortOrder: String(c.sortOrder), active: c.active }])));
    } catch (e: any) { setError(e?.code || 'SERVER_ERROR'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save(c: AdminCase) {
    const e = edits[c.id];
    setBusy(`save-${c.id}`);
    try {
      await patch(`/api/admin/cases/${c.id}`, { price: Math.max(1, Math.round(Number(e.price) || c.price)), animation: e.animation, glowColor: e.glowColor, sortOrder: Math.max(0, Math.round(Number(e.sortOrder) || 0)), isActive: e.active });
      toast(t('admin.saved'), 'success');
      load();
    } catch (err) { toast(t('errors.SERVER_ERROR'), 'error'); } finally { setBusy(''); }
  }
  async function toggleActive(c: AdminCase) {
    setBusy(`active-${c.id}`);
    try { await patch(`/api/admin/cases/${c.id}`, { isActive: !c.active }); load(); }
    catch { toast(t('errors.SERVER_ERROR'), 'error'); } finally { setBusy(''); }
  }
  async function create() {
    setBusy('create');
    try {
      await post('/api/admin/cases', { slug: form.slug.trim(), price: Math.max(1, Math.round(Number(form.price) || 500)), glowColor: form.glowColor, baseColor: form.baseColor, animation: form.animation, sortOrder: Math.max(0, Math.round(Number(form.sortOrder) || 50)) });
      toast(t('admin.saved'), 'success');
      setCreateOpen(false); setForm({ slug: '', price: '500', glowColor: '#f7cf4d', baseColor: '#1f2937', animation: 'burst', sortOrder: '50' });
      load();
    } catch (e: any) { toast(e?.code === 'SLUG_TAKEN' ? t('errors.SLUG_TAKEN') : t('errors.SERVER_ERROR'), 'error'); } finally { setBusy(''); }
  }
  async function remove() {
    if (!delCase) return;
    setBusy('del');
    try {
      const res = await del<{ deactivated?: boolean; deleted?: boolean }>(`/api/admin/cases/${delCase.id}`);
      toast(res.deactivated ? t('admin.caseDeactivated') : t('admin.caseDeleted'), 'success');
      setDelCase(null); load();
    } catch { toast(t('errors.SERVER_ERROR'), 'error'); } finally { setBusy(''); }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-400">{t('admin.casesHint')}</p>
        <Button variant="gold" size="sm" onClick={() => setCreateOpen(true)} icon={<Plus size={15} />}>{t('admin.newCase')}</Button>
      </div>
      {error && <ErrorBox text={t('errors.SERVER_ERROR')} onRetry={load} />}
      {loading ? <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div> : (
        <div className="space-y-2.5">
          {items.map((c) => {
            const e = edits[c.id]; if (!e) return null;
            return (
              <div key={c.id} className={clsx('panel flex flex-col gap-3 p-4 xl:flex-row xl:items-center', !c.active && 'opacity-70')}>
                <div className="flex min-w-[220px] flex-1 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1" style={{ background: `${c.glowColor}1c`, color: c.glowColor, borderColor: c.glowColor, boxShadow: `inset 0 0 0 1px ${c.glowColor}44` }}><Boxes size={20} /></span>
                  <div className="min-w-0">
                    <div className="truncate font-display font-bold text-white">{t(`case.${c.slug}.name` as any) === `case.${c.slug}.name` ? c.slug : t(`case.${c.slug}.name` as any)}</div>
                    <div className="truncate text-[11px] text-slate-500">{c.slug} · {t('admin.poolCount', { n: c.poolCount })} · {t('admin.openingsCount', { n: num(c.openings) })}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 xl:w-[620px]">
                  <label className="block"><span className="mb-1 block text-[9px] font-bold uppercase tracking-wider text-slate-500">{t('admin.price')}</span><input className="input py-1.5 font-tech text-sm" type="number" min={1} value={e.price} onChange={(ev) => setEdits({ ...edits, [c.id]: { ...e, price: ev.target.value } })} /></label>
                  <label className="block"><span className="mb-1 block text-[9px] font-bold uppercase tracking-wider text-slate-500">{t('admin.animation')}</span><select className="input py-1.5 text-sm" value={e.animation} onChange={(ev) => setEdits({ ...edits, [c.id]: { ...e, animation: ev.target.value } })}>{ANIMATIONS.map((a) => <option key={a} value={a}>{t(`caseAnim.${a}` as any)}</option>)}</select></label>
                  <label className="block"><span className="mb-1 block text-[9px] font-bold uppercase tracking-wider text-slate-500">{t('admin.glowColor')}</span><input className="h-[34px] w-full cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-1" type="color" value={e.glowColor} onChange={(ev) => setEdits({ ...edits, [c.id]: { ...e, glowColor: ev.target.value } })} /></label>
                  <label className="block"><span className="mb-1 block text-[9px] font-bold uppercase tracking-wider text-slate-500">{t('admin.sortOrder')}</span><input className="input py-1.5 font-tech text-sm" type="number" min={0} value={e.sortOrder} onChange={(ev) => setEdits({ ...edits, [c.id]: { ...e, sortOrder: ev.target.value } })} /></label>
                  <button onClick={() => setEdits({ ...edits, [c.id]: { ...e, active: !e.active } })} className={clsx('self-end rounded-lg border px-2 py-1.5 text-xs font-bold transition', e.active ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300' : 'border-white/10 text-slate-400')}>{e.active ? t('admin.active') : t('admin.inactive')}</button>
                </div>
                <div className="flex shrink-0 flex-wrap gap-1.5">
                  <Button size="xs" variant="gold" loading={busy === `save-${c.id}`} onClick={() => save(c)}>{t('common.save')}</Button>
                  <Button size="xs" variant="outline" onClick={() => setPoolCase(c)} icon={<Pencil size={12} />}>{t('admin.editPool')}</Button>
                  <Button size="xs" variant="ghost" loading={busy === `active-${c.id}`} onClick={() => toggleActive(c)}>{c.active ? t('admin.deactivate') : t('admin.activate')}</Button>
                  <Button size="xs" variant="ghost" className="text-red-300" onClick={() => setDelCase(c)} icon={<Trash2 size={12} />} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {poolCase && <PoolEditor c={poolCase} onClose={() => { setPoolCase(null); load(); }} />}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={t('admin.newCase')} size="md"
        footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>{t('common.cancel')}</Button><Button variant="gold" loading={busy === 'create'} disabled={!/^[a-z0-9-]{3,30}$/.test(form.slug.trim())} onClick={create}>{t('common.create')}</Button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2"><span className="label">{t('admin.slug')} *</span><input className="input font-mono" placeholder="my-case" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })} /><span className="mt-1 block text-[11px] text-slate-500">{t('admin.slugHint')}</span></label>
          <label className="block"><span className="label">{t('admin.price')}</span><input className="input" type="number" min={1} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
          <label className="block"><span className="label">{t('admin.sortOrder')}</span><input className="input" type="number" min={0} value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} /></label>
          <label className="block"><span className="label">{t('admin.glowColor')}</span><input className="h-10 w-full cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-1" type="color" value={form.glowColor} onChange={(e) => setForm({ ...form, glowColor: e.target.value })} /></label>
          <label className="block"><span className="label">{t('admin.baseColor')}</span><input className="h-10 w-full cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-1" type="color" value={form.baseColor} onChange={(e) => setForm({ ...form, baseColor: e.target.value })} /></label>
          <label className="block sm:col-span-2"><span className="label">{t('admin.animation')}</span><select className="input" value={form.animation} onChange={(e) => setForm({ ...form, animation: e.target.value })}>{ANIMATIONS.map((a) => <option key={a} value={a}>{t(`caseAnim.${a}` as any)}</option>)}</select></label>
        </div>
      </Modal>

      <ConfirmDialog open={!!delCase} title={t('admin.deleteCase')} text={delCase?.openings ? t('admin.deleteCaseSoft') : t('admin.deleteCaseHard')} danger loading={busy === 'del'} confirmLabel={t('common.delete')} onConfirm={remove} onCancel={() => setDelCase(null)} />
      <span className="hidden">{lang}</span>
    </div>
  );
}

function PoolEditor({ c, onClose }: { c: AdminCase; onClose: () => void }) {
  const { t } = useT();
  const toast = useApp((s) => s.toast);
  const [pool, setPool] = useState<PoolItem[]>([]);
  const [orig, setOrig] = useState<PoolItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<CatalogItem[]>([]);
  const [searching, setSearching] = useState(false);

  const load = useCallback(async () => {
    try { const res = await get<{ items: PoolItem[] }>(`/api/admin/cases/${c.id}/pool`); setPool(res.items.map(({ probability, ...x }) => ({ ...x, weight: x.weight }))); setOrig(res.items); }
    catch { toast(t('errors.SERVER_ERROR'), 'error'); } finally { setLoading(false); }
  }, [c.id, toast]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const term = q.trim();
    if (!term) { setResults([]); return; }
    setSearching(true);
    const id = window.setTimeout(() => {
      get<{ items: CatalogItem[] }>(`/api/admin/items${qs({ q: term, limit: 20 })}`).then((r) => setResults(r.items)).catch(() => setResults([])).finally(() => setSearching(false));
    }, 250);
    return () => window.clearTimeout(id);
  }, [q]);

  const total = pool.reduce((s, x) => s + (Number(x.weight) || 0), 0) || 1;
  const ev = pool.reduce((s, x) => s + (x.baseValue * (Number(x.weight) || 0)) / total, 0);
  const rtp = c.price > 0 ? (ev / c.price) * 100 : 0;
  const inPool = new Set(pool.map((p) => p.itemId));
  const dirty = JSON.stringify(pool.map((p) => [p.itemId, p.weight])) !== JSON.stringify(orig.map((p) => [p.itemId, p.weight]));

  function add(it: CatalogItem) { setPool((p) => [...p, { itemId: it.id, name: it.name, rarity: it.rarity, category: it.category, baseValue: it.baseValue, color: it.color, weight: 1000 }]); }

  async function save() {
    if (pool.length === 0) { toast(t('admin.poolMin'), 'error'); return; }
    setSaving(true);
    try {
      await put(`/api/admin/cases/${c.id}/pool`, { items: pool.map((p) => ({ itemId: p.itemId, weight: Math.max(1, Math.round(Number(p.weight) || 1)) })) });
      toast(t('admin.saved'), 'success');
      onClose();
    } catch { toast(t('errors.SERVER_ERROR'), 'error'); } finally { setSaving(false); }
  }

  return (
    <Modal open onClose={onClose} title={`${t('admin.editPool')} · ${c.slug}`} size="lg"
      footer={<><span className="mr-auto hidden text-[11px] text-slate-400 sm:inline">{t('admin.evLabel')}: <b className="font-tech text-gold-200">{num(Math.round(ev))} CR</b> · RTP <b className={rtp > 105 ? 'text-red-300' : 'text-emerald-300'}>{rtp.toFixed(1)}%</b></span><Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button variant="gold" loading={saving} disabled={!dirty} onClick={save}>{t('common.save')}</Button></>}>
      <div className="space-y-4">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input className="input pl-9 py-2 text-sm" placeholder={t('admin.addItemToPool')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {searching && <p className="text-xs text-slate-500">{t('common.loading')}</p>}
        {results.length > 0 && (
          <div className="grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-white/10 bg-black/30 p-2 thin-scrollbar sm:grid-cols-2">
            {results.map((it) => (
              <button key={it.id} onClick={() => add(it)} disabled={inPool.has(it.id)} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] px-2.5 py-1.5 text-left text-xs transition hover:border-gold-400/40 disabled:opacity-40">
                <span className="flex min-w-0 items-center gap-2"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: RARITY_HEX[it.rarity as keyof typeof RARITY_HEX] }} /><span className="truncate" style={{ color: it.color }}>{it.name}</span></span>
                <span className="shrink-0 font-tech text-slate-400">{num(it.baseValue)} CR {inPool.has(it.id) ? '✓' : '+'}</span>
              </button>
            ))}
          </div>
        )}

        {loading ? <Skeleton className="h-48" /> : (
          <div className="max-h-[42vh] overflow-y-auto rounded-xl border border-white/[0.07] thin-scrollbar">
            <table className="table-base">
              <thead className="sticky top-0 z-10"><tr><th>{t('admin.item')}</th><th>{t('admin.rarity')}</th><th className="text-right">{t('admin.value')}</th><th className="w-28 text-right">{t('admin.weight')}</th><th className="w-20 text-right">{t('admin.probability')}</th><th /></tr></thead>
              <tbody>
                {pool.map((p) => (
                  <tr key={p.itemId}>
                    <td className="max-w-[220px] truncate font-semibold" style={{ color: p.color }}>{p.name}</td>
                    <td><span className="text-[11px] font-bold" style={{ color: RARITY_HEX[p.rarity as keyof typeof RARITY_HEX] }}>{t(`rarity.${p.rarity}` as any)}</span></td>
                    <td className="text-right font-tech text-slate-300">{num(p.baseValue)}</td>
                    <td className="text-right"><input className="input px-2 py-1 text-right font-tech text-xs" type="number" min={1} value={p.weight} onChange={(e) => setPool((list) => list.map((x) => (x.itemId === p.itemId ? { ...x, weight: Number(e.target.value) } : x)))} /></td>
                    <td className="text-right font-tech text-xs text-gold-200">{(((Number(p.weight) || 0) / total) * 100).toFixed(2)}%</td>
                    <td className="text-right"><button onClick={() => setPool((list) => list.filter((x) => x.itemId !== p.itemId))} className="rounded-md p-1 text-red-300 hover:bg-red-500/15"><Trash2 size={13} /></button></td>
                  </tr>
                ))}
                {pool.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-sm text-slate-500">{t('admin.poolEmpty')}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-[11px] text-slate-500">{t('admin.poolHint')}</p>
      </div>
    </Modal>
  );
}
