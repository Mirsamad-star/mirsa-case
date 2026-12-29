import { useCallback, useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { del, get, patch, post, qs } from '../../lib/api';
import { num } from '../../lib/format';
import { CATEGORIES, RARITIES, RARITY_HEX } from '../../lib/constants';
import { Button, ConfirmDialog, ErrorBox, Field, Modal, Pagination, Skeleton } from '../../components/ui';
import { ItemArt } from '../../components/ItemIcon';

const LIMIT = 20;

interface AItem {
  id: number; name: string; category: string; rarity: string; quality: string; collection: string; description: string;
  baseValue: number; color: string; accent: string; pattern: number; active: boolean; inPools: number; owned: number;
  imageUrl?: string | null; modelUrl?: string | null;
}

const emptyForm = { name: '', category: 'rifle', rarity: 'mil_spec', quality: 'Factory New', collection: '', description: '', baseValue: '100', color: '#4ea5ff' };

export function AdminItems() {
  const { t } = useT();
  const toast = useApp((s) => s.toast);
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [category, setCategory] = useState('');
  const [rarity, setRarity] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState<AItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [eForm, setEForm] = useState({ name: '', baseValue: '', quality: '', description: '', active: true, imageUrl: '' });
  const [busy, setBusy] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [delItem, setDelItem] = useState<AItem | null>(null);

  useEffect(() => { const id = window.setTimeout(() => { setTerm(q.trim()); setPage(1); }, 300); return () => window.clearTimeout(id); }, [q]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await get<{ items: AItem[]; total: number }>(`/api/admin/items${qs({ q: term, category, rarity, page, limit: LIMIT })}`);
      setItems(res.items); setTotal(res.total);
    } catch { setError('SERVER_ERROR'); } finally { setLoading(false); }
  }, [term, category, rarity, page]);
  useEffect(() => { load(); }, [load]);

  async function create() {
    setBusy('create');
    try {
      await post('/api/admin/items', {
        name: form.name.trim(), category: form.category, rarity: form.rarity, quality: form.quality.trim() || 'Factory New',
        collection: form.collection.trim() || 'Custom Series', description: form.description.trim(), baseValue: Math.max(1, Math.round(Number(form.baseValue) || 1)), color: form.color,
      });
      toast(t('admin.saved'), 'success'); setCreateOpen(false); setForm(emptyForm); load();
    } catch (e: any) { toast(e?.code === 'VALIDATION_ERROR' ? t('errors.VALIDATION_ERROR') : t('admin.invalidAmount'), 'error'); } finally { setBusy(''); }
  }
  function openEdit(it: AItem) { setEdit(it); setEForm({ name: it.name, baseValue: String(it.baseValue), quality: it.quality, description: it.description, active: it.active, imageUrl: it.imageUrl || '' }); }
  async function saveEdit() {
    if (!edit) return;
    setBusy('edit');
    try {
      await patch(`/api/admin/items/${edit.id}`, { name: eForm.name.trim(), baseValue: Math.max(1, Math.round(Number(eForm.baseValue) || 1)), quality: eForm.quality.trim(), description: eForm.description.trim(), isActive: eForm.active, imageUrl: eForm.imageUrl.trim() || null });
      toast(t('admin.saved'), 'success'); setEdit(null); load();
    } catch (e: any) { toast(e?.code && t(`errors.${e.code}` as any) !== `errors.${e.code}` ? t(`errors.${e.code}` as any) : t('errors.SERVER_ERROR'), 'error'); } finally { setBusy(''); }
  }
  async function uploadImage(file: File | null) {
    if (!edit || !file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) { toast(t('catalog.badFile'), 'error'); return; }
    setUploading(true);
    try {
      const res = await fetch(`/api/admin/items/${edit.id}/image`, { method: 'POST', headers: { 'x-requested-with': 'mirsa', 'content-type': file.type }, body: file, credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(data?.error || 'SERVER_ERROR'), { code: data?.error });
      setEForm((f) => ({ ...f, imageUrl: data.imageUrl }));
      setEdit((it) => (it ? { ...it, imageUrl: data.imageUrl } : it));
      toast(t('catalog.uploaded'), 'success'); load();
    } catch (e: any) { toast(e?.code && t(`errors.${e.code}` as any) !== `errors.${e.code}` ? t(`errors.${e.code}` as any) : t('errors.SERVER_ERROR'), 'error'); } finally { setUploading(false); }
  }
  async function removeImage() {
    if (!edit) return;
    setUploading(true);
    try {
      await del(`/api/admin/items/${edit.id}/image`);
      setEForm((f) => ({ ...f, imageUrl: '' }));
      setEdit((it) => (it ? { ...it, imageUrl: null } : it));
      toast(t('catalog.removed'), 'success'); load();
    } catch { toast(t('errors.SERVER_ERROR'), 'error'); } finally { setUploading(false); }
  }
  async function remove() {
    if (!delItem) return;
    setBusy('del');
    try {
      const res = await del<{ deactivated?: boolean; deleted?: boolean }>(`/api/admin/items/${delItem.id}`);
      toast(res.deactivated ? t('admin.itemDeactivated') : t('admin.itemDeleted'), 'success'); setDelItem(null); load();
    } catch { toast(t('errors.SERVER_ERROR'), 'error'); } finally { setBusy(''); }
  }

  return (
    <div className="space-y-4">
      <div className="panel flex flex-col gap-2.5 p-4 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input className="input pl-9" placeholder={t('admin.searchItems')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input lg:w-44" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
          <option value="">{t('market.allCategories')}</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{t(`category.${c}` as any)}</option>)}
        </select>
        <select className="input lg:w-44" value={rarity} onChange={(e) => { setRarity(e.target.value); setPage(1); }}>
          <option value="">{t('market.allRarities')}</option>
          {RARITIES.map((r) => <option key={r} value={r}>{t(`rarity.${r}` as any)}</option>)}
        </select>
        <Button variant="gold" size="sm" onClick={() => setCreateOpen(true)} icon={<Plus size={15} />}>{t('admin.newItem')}</Button>
      </div>

      {error && <ErrorBox text={t('errors.SERVER_ERROR')} onRetry={load} />}
      <div className="panel overflow-hidden">
        {loading ? <div className="space-y-2 p-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div> : (
          <div className="overflow-x-auto thin-scrollbar">
            <table className="table-base min-w-[880px]">
              <thead><tr>
                <th>ID</th><th>{t('catalog.imageCol')}</th><th>{t('admin.item')}</th><th>{t('admin.category')}</th><th>{t('admin.rarity')}</th><th>{t('admin.quality')}</th>
                <th className="text-right">{t('admin.value')}</th><th className="text-right">{t('admin.inPools')}</th><th className="text-right">{t('admin.owned')}</th><th>{t('admin.status')}</th><th />
              </tr></thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id} className={clsx(!it.active && 'opacity-55')}>
                    <td className="font-tech text-slate-500">#{it.id}</td>
                    <td><div className="h-9 w-14"><ItemArt item={{ id: it.id, category: it.category as any, color: it.color, rarity: it.rarity as any, imageUrl: it.imageUrl }} className="h-full w-full" /></div></td>
                    <td><span className="font-semibold" style={{ color: it.color }}>{it.name}</span><div className="max-w-[220px] truncate text-[10px] text-slate-500">{it.collection}</div></td>
                    <td className="text-slate-400">{t(`category.${it.category}` as any)}</td>
                    <td><span className="text-xs font-bold" style={{ color: RARITY_HEX[it.rarity as keyof typeof RARITY_HEX] }}>{t(`rarity.${it.rarity}` as any)}</span></td>
                    <td className="text-xs text-slate-400">{it.quality}</td>
                    <td className="text-right font-tech text-gold-200">{num(it.baseValue)}</td>
                    <td className="text-right font-tech text-slate-300">{it.inPools}</td>
                    <td className="text-right font-tech text-slate-300">{num(it.owned)}</td>
                    <td>{it.active ? <span className="chip border-emerald-400/25 px-2 py-0.5 text-[10px] text-emerald-300">{t('admin.active')}</span> : <span className="chip px-2 py-0.5 text-[10px] text-slate-400">{t('admin.inactive')}</span>}</td>
                    <td className="whitespace-nowrap text-right">
                      <button onClick={() => openEdit(it)} className="rounded-md p-1.5 text-slate-300 transition hover:bg-gold-400/15 hover:text-gold-300" title={t('common.edit')}><Pencil size={14} /></button>
                      <button onClick={() => setDelItem(it)} className="rounded-md p-1.5 text-red-300 transition hover:bg-red-500/15" title={t('common.delete')}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                ))}
                {items.length === 0 && <tr><td colSpan={11} className="py-10 text-center text-sm text-slate-500">{t('market.empty')}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-white/[0.06] px-4 py-3"><Pagination page={page} limit={LIMIT} total={total} onPage={setPage} /></div>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={t('admin.newItem')} size="md"
        footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>{t('common.cancel')}</Button><Button variant="gold" loading={busy === 'create'} disabled={form.name.trim().length < 3} onClick={create}>{t('common.create')}</Button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('admin.name')} className="sm:col-span-2"><input className="input" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label={t('admin.category')}><select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c} value={c}>{t(`category.${c}` as any)}</option>)}</select></Field>
          <Field label={t('admin.rarity')}><select className="input" value={form.rarity} onChange={(e) => setForm({ ...form, rarity: e.target.value })}>{RARITIES.map((r) => <option key={r} value={r}>{t(`rarity.${r}` as any)}</option>)}</select></Field>
          <Field label={t('admin.quality')}><input className="input" maxLength={30} value={form.quality} onChange={(e) => setForm({ ...form, quality: e.target.value })} /></Field>
          <Field label={t('admin.collection')}><input className="input" maxLength={40} value={form.collection} onChange={(e) => setForm({ ...form, collection: e.target.value })} /></Field>
          <Field label={t('admin.value')}><input className="input" type="number" min={1} value={form.baseValue} onChange={(e) => setForm({ ...form, baseValue: e.target.value })} /></Field>
          <Field label={t('admin.color')}><input className="h-10 w-full cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-1" type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} /></Field>
          <Field label={t('admin.description')} className="sm:col-span-2"><textarea className="input" maxLength={300} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        </div>
      </Modal>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit ? `${t('common.edit')} · #${edit.id}` : ''} size="md"
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>{t('common.cancel')}</Button><Button variant="gold" loading={busy === 'edit'} disabled={eForm.name.trim().length < 3} onClick={saveEdit}>{t('common.save')}</Button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <span className="label">{t('catalog.imageCol')}</span>
            <div className="flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 sm:flex-row sm:items-center">
              <div className="flex h-24 w-full shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-black/40 sm:w-44">
                {edit && <ItemArt item={{ id: edit.id, category: edit.category as any, color: edit.color, rarity: edit.rarity as any, imageUrl: eForm.imageUrl || null }} className="h-20 w-full p-1" />}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { uploadImage(e.target.files?.[0] || null); e.target.value = ''; }} />
                  <Button type="button" size="sm" variant="outline" loading={uploading} onClick={() => fileRef.current?.click()} icon={<Upload size={14} />}>{t('catalog.upload')}</Button>
                  {eForm.imageUrl && <Button type="button" size="sm" variant="ghost" className="text-red-300" disabled={uploading} onClick={removeImage} icon={<Trash2 size={13} />}>{t('catalog.removeImage')}</Button>}
                </div>
                <input className="input py-1.5 text-xs" maxLength={600} placeholder={t('catalog.imageUrl') + ' — https://… /uploads/…'} value={eForm.imageUrl} onChange={(e) => setEForm({ ...eForm, imageUrl: e.target.value })} />
                <p className="flex items-center gap-1.5 text-[10px] text-slate-500"><ImageIcon size={11} />{t('catalog.badFile')}</p>
              </div>
            </div>
          </div>
          <Field label={t('admin.name')} className="sm:col-span-2"><input className="input" maxLength={80} value={eForm.name} onChange={(e) => setEForm({ ...eForm, name: e.target.value })} /></Field>
          <Field label={t('admin.value')}><input className="input" type="number" min={1} value={eForm.baseValue} onChange={(e) => setEForm({ ...eForm, baseValue: e.target.value })} /></Field>
          <Field label={t('admin.quality')}><input className="input" maxLength={30} value={eForm.quality} onChange={(e) => setEForm({ ...eForm, quality: e.target.value })} /></Field>
          <Field label={t('admin.description')} className="sm:col-span-2"><textarea className="input" maxLength={300} value={eForm.description} onChange={(e) => setEForm({ ...eForm, description: e.target.value })} /></Field>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-200 sm:col-span-2">
            <input type="checkbox" className="h-4 w-4 accent-gold-400" checked={eForm.active} onChange={(e) => setEForm({ ...eForm, active: e.target.checked })} />{t('admin.active')}
          </label>
        </div>
      </Modal>

      <ConfirmDialog open={!!delItem} title={t('admin.deleteItem')} text={delItem && (delItem.owned + delItem.inPools > 0) ? t('admin.deleteItemSoft') : t('admin.deleteItemHard')} danger loading={busy === 'del'} confirmLabel={t('common.delete')} onConfirm={remove} onCancel={() => setDelItem(null)} />
    </div>
  );
}
