import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarClock, Eye, Image as ImageIcon, Megaphone, Pause, Pencil, Plus, Save, Sparkles, Trash2, Upload, X } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { del, get, patch, post, postRaw } from '../../lib/api';
import { useErr } from '../../lib/useError';
import { AD_STATUS_TONE, formatAdDate, formatPrize, type AdCurrency, type AdPrize, type Advertisement } from '../../lib/advertisements';
import { AdPreviewModal } from '../../components/AdvertisementPopup';
import { BannerGenerator } from '../../components/BannerGenerator';
import type { BannerFormat } from '../../lib/bannerRenderer';
import { Button, ConfirmDialog, EmptyState, ErrorBox, Field, Modal, PageHeader, Skeleton, StatusPill } from '../../components/ui';

type Position = 1 | 2 | 3;
type SaveMode = '' | 'draft' | 'publish' | 'pause' | 'delete';

interface PrizeField { position: Position; enabled: boolean; amount: string }
interface AdFormState {
  title: string;
  headline: string;
  description: string;
  bannerUrl: string;
  bannerBlob: Blob | null;
  bannerPreview: string;
  bannerMobileUrl: string;
  bannerMobileBlob: Blob | null;
  bannerMobilePreview: string;
  startsAt: string;
  endsAt: string;
  currency: AdCurrency;
  prizes: PrizeField[];
  prizeMessage: string;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

function toLocalInput(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function fromLocalInput(value: string): number {
  if (!value) return NaN;
  return new Date(value).getTime();
}

function newForm(): AdFormState {
  const start = new Date();
  start.setSeconds(0, 0);
  const end = new Date(start.getTime() + 7 * 86400000);
  end.setHours(23, 59, 0, 0);
  return {
    title: '',
    headline: '',
    description: '',
    bannerUrl: '',
    bannerBlob: null,
    bannerPreview: '',
    bannerMobileUrl: '',
    bannerMobileBlob: null,
    bannerMobilePreview: '',
    startsAt: toLocalInput(start.getTime()),
    endsAt: toLocalInput(end.getTime()),
    currency: 'UZS',
    prizes: [
      { position: 1, enabled: true, amount: '' },
      { position: 2, enabled: false, amount: '' },
      { position: 3, enabled: false, amount: '' },
    ],
    prizeMessage: '',
  };
}

function adToForm(ad: Advertisement): AdFormState {
  return {
    title: ad.title,
    headline: ad.headline,
    description: ad.description,
    bannerUrl: ad.bannerUrl || '',
    bannerBlob: null,
    bannerPreview: ad.bannerUrl || '',
    bannerMobileUrl: ad.bannerMobileUrl || '',
    bannerMobileBlob: null,
    bannerMobilePreview: ad.bannerMobileUrl || '',
    startsAt: toLocalInput(ad.startsAt),
    endsAt: toLocalInput(ad.endsAt),
    currency: ad.currency,
    prizes: [1, 2, 3].map((position) => {
      const prize = ad.prizes.find((p) => p.position === position);
      return { position: position as Position, enabled: prize?.enabled ?? position === 1, amount: prize && prize.amount > 0 ? String(prize.amount) : '' };
    }),
    prizeMessage: ad.prizeMessage,
  };
}

async function compressBanner(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  try {
    const W = 1600;
    const H = 900;
    const scale = Math.max(W / bmp.width, H / bmp.height);
    const sw = W / scale;
    const sh = H / scale;
    const sx = (bmp.width - sw) / 2;
    const sy = (bmp.height - sh) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, W, H);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode'))), 'image/jpeg', 0.86);
    });
  } finally {
    bmp.close?.();
  }
}

function revokeBlob(url: string) {
  if (url.startsWith('blob:')) {
    try { URL.revokeObjectURL(url); } catch { /* ignore */ }
  }
}

function FormSection({ icon, title, hint, children }: { icon: ReactNode; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
      <div className="mb-3 flex items-center gap-2 font-display text-[11px] font-bold uppercase tracking-[0.16em] text-gold-300">
        {icon}{title}
      </div>
      {hint && <p className="-mt-1.5 mb-3 text-xs leading-relaxed text-slate-500">{hint}</p>}
      {children}
    </section>
  );
}

export function AdminAdvertisements() {
  const { t } = useT();
  const errText = useErr();
  const toast = useApp((s) => s.toast);

  const [items, setItems] = useState<Advertisement[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Advertisement | null>(null);
  const [form, setForm] = useState<AdFormState>(newForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState<SaveMode>('');

  const [preview, setPreview] = useState<Advertisement | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Advertisement | null>(null);

  const previewUrlRef = useRef({ desktop: '', mobile: '' });
  useEffect(() => { previewUrlRef.current = { desktop: form.bannerPreview, mobile: form.bannerMobilePreview }; }, [form.bannerPreview, form.bannerMobilePreview]);
  useEffect(() => () => {
    revokeBlob(previewUrlRef.current.desktop);
    revokeBlob(previewUrlRef.current.mobile);
  }, []);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const res = await get<{ items: Advertisement[] }>('/api/admin/advertisements');
      setItems(res.items || []);
    } catch (e) {
      setLoadError(errText(e));
    } finally {
      setLoading(false);
    }
  }, [errText]);

  useEffect(() => { void load(); }, [load]);

  function disposePreview() {
    revokeBlob(form.bannerPreview);
    revokeBlob(form.bannerMobilePreview);
  }

  function openCreate() {
    disposePreview();
    setGeneratorOpen(false);
    setEditing(null);
    setForm(newForm());
    setFormError('');
    setEditorOpen(true);
  }

  function openEdit(ad: Advertisement) {
    disposePreview();
    setGeneratorOpen(false);
    setEditing(ad);
    setForm(adToForm(ad));
    setFormError('');
    setEditorOpen(true);
  }

  function closeEditor() {
    disposePreview();
    setGeneratorOpen(false);
    setEditorOpen(false);
    setEditing(null);
    setSaving('');
  }

  function openPreview(ad: Advertisement) {
    setPreview(ad);
    setPreviewOpen(true);
  }

  function togglePrize(position: Position, enabled: boolean) {
    if (position === 1) return;
    setForm((f) => ({ ...f, prizes: f.prizes.map((p) => (p.position === position ? { ...p, enabled } : p)) }));
  }

  function applyPreset(last: 1 | 2 | 3) {
    setForm((f) => ({ ...f, prizes: f.prizes.map((p) => ({ ...p, enabled: p.position <= last })) }));
  }

  function setPrizeAmount(position: Position, amount: string) {
    setForm((f) => ({ ...f, prizes: f.prizes.map((p) => (p.position === position ? { ...p, amount } : p)) }));
  }

  async function onBannerPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast(t('advert.badBanner'), 'error');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast(t('advert.badBanner'), 'error');
      return;
    }
    try {
      const blob = await compressBanner(file);
      const url = URL.createObjectURL(blob);
      const old = form.bannerPreview;
      revokeBlob(old);
      setForm((f) => ({ ...f, bannerBlob: blob, bannerPreview: url }));
      setFormError('');
    } catch {
      toast(t('advert.badBanner'), 'error');
    }
  }

  function removeBanner() {
    revokeBlob(form.bannerPreview);
    setForm((f) => ({ ...f, bannerUrl: '', bannerBlob: null, bannerPreview: '' }));
  }

  function removeMobileBanner() {
    revokeBlob(form.bannerMobilePreview);
    setForm((f) => ({ ...f, bannerMobileUrl: '', bannerMobileBlob: null, bannerMobilePreview: '' }));
  }

  // Saves a generator image to the existing advertisement, or attaches it to a new unsaved form.
  async function saveGeneratedBanner(blob: Blob, format: BannerFormat) {
    try {
      if (editing) {
        const uploaded = await postRaw<{ imageUrl: string }>('/api/admin/advertisements/banner', blob, blob.type || 'image/jpeg');
        const key = format === 'mobile' ? 'bannerMobileUrl' : 'bannerUrl';
        const res = await patch<{ advertisement: Advertisement }>(`/api/admin/advertisements/${editing.id}`, { [key]: uploaded.imageUrl });
        const updated = res.advertisement;
        setEditing(updated);
        setItems((list) => list.map((a) => (a.id === updated.id ? updated : a)));
        setForm((f) => {
          if (format === 'mobile') {
            revokeBlob(f.bannerMobilePreview);
            return { ...f, bannerMobileUrl: uploaded.imageUrl, bannerMobileBlob: null, bannerMobilePreview: uploaded.imageUrl };
          }
          revokeBlob(f.bannerPreview);
          return { ...f, bannerUrl: uploaded.imageUrl, bannerBlob: null, bannerPreview: uploaded.imageUrl };
        });
        toast(t(format === 'mobile' ? 'bannerGen.savedMobile' : 'bannerGen.savedDesktop'), 'success');
        return;
      }
      const previewUrl = URL.createObjectURL(blob);
      setForm((f) => {
        if (format === 'mobile') {
          revokeBlob(f.bannerMobilePreview);
          return { ...f, bannerMobileBlob: blob, bannerMobilePreview: previewUrl };
        }
        revokeBlob(f.bannerPreview);
        return { ...f, bannerBlob: blob, bannerPreview: previewUrl };
      });
      toast(t(format === 'mobile' ? 'bannerGen.appliedMobile' : 'bannerGen.appliedDesktop'), 'success');
    } catch (e) {
      throw new Error(errText(e));
    }
  }

  function validateForm(forPublish: boolean, showError = true): string {
    let error = '';
    if (form.title.trim().length < 2) error = t('advert.errTitle');
    else if (form.headline.trim().length < 2) error = t('advert.errHeadline');
    else {
      const startsAt = fromLocalInput(form.startsAt);
      const endsAt = fromLocalInput(form.endsAt);
      if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt <= startsAt) error = t('advert.errDates');
      else if (forPublish && endsAt <= Date.now()) error = t('advert.errExpired');
      else {
        const first = form.prizes.find((p) => p.position === 1);
        if (!first?.enabled) error = t('advert.errFirstPrize');
        else if (form.prizes.some((p) => p.enabled && !(Number(p.amount) >= 1))) error = t('advert.errPrizeAmount');
      }
    }
    if (showError) setFormError(error);
    return error;
  }

  function previewFromForm(): Advertisement {
    const nowTs = Date.now();
    const starts = fromLocalInput(form.startsAt);
    const ends = fromLocalInput(form.endsAt);
    const prizes: AdPrize[] = form.prizes.map((p) => ({
      position: p.position,
      enabled: p.enabled,
      amount: Math.max(0, Math.round(Number(p.amount) || 0)),
    }));
    return {
      id: editing?.id ?? 0,
      title: form.title.trim() || t('advert.createTitle'),
      headline: form.headline.trim() || 'COMPETE FOR THE PRIZE!',
      description: form.description.trim(),
      bannerUrl: form.bannerPreview || null,
      bannerMobileUrl: form.bannerMobilePreview || null,
      startsAt: Number.isFinite(starts) ? starts : nowTs,
      endsAt: Number.isFinite(ends) ? ends : nowTs + 7 * 86400000,
      currency: form.currency,
      prizes,
      prizeMessage: form.prizeMessage.trim(),
      totalPrize: prizes.reduce((sum, p) => sum + (p.enabled ? p.amount : 0), 0),
      status: editing?.status ?? 'draft',
      storedStatus: editing?.storedStatus ?? 'draft',
      createdAt: editing?.createdAt ?? nowTs,
      updatedAt: editing?.updatedAt ?? nowTs,
      publishedAt: editing?.publishedAt ?? null,
    };
  }

  function handlePreview() {
    if (validateForm(false)) return;
    openPreview(previewFromForm());
  }

  async function save(mode: 'draft' | 'publish') {
    if (saving) return;
    if (validateForm(mode === 'publish')) return;
    setSaving(mode);
    setFormError('');
    try {
      let bannerUrl = form.bannerUrl || '';
      let bannerMobileUrl = form.bannerMobileUrl || '';
      if (form.bannerBlob) {
        const uploaded = await postRaw<{ imageUrl: string }>('/api/admin/advertisements/banner', form.bannerBlob, form.bannerBlob.type || 'image/jpeg');
        bannerUrl = uploaded.imageUrl;
        const old = form.bannerPreview;
        revokeBlob(old);
        setForm((f) => ({ ...f, bannerUrl: uploaded.imageUrl, bannerPreview: uploaded.imageUrl, bannerBlob: null }));
      }
      if (form.bannerMobileBlob) {
        const uploaded = await postRaw<{ imageUrl: string }>('/api/admin/advertisements/banner', form.bannerMobileBlob, form.bannerMobileBlob.type || 'image/jpeg');
        bannerMobileUrl = uploaded.imageUrl;
        const old = form.bannerMobilePreview;
        revokeBlob(old);
        setForm((f) => ({ ...f, bannerMobileUrl: uploaded.imageUrl, bannerMobilePreview: uploaded.imageUrl, bannerMobileBlob: null }));
      }
      const prizes: AdPrize[] = form.prizes.map((p) => ({
        position: p.position,
        enabled: p.enabled,
        amount: p.enabled ? Math.max(0, Math.round(Number(p.amount) || 0)) : 0,
      }));
      const payload = {
        title: form.title.trim(),
        headline: form.headline.trim(),
        description: form.description.trim(),
        bannerUrl: bannerUrl || null,
        bannerMobileUrl: bannerMobileUrl || null,
        startsAt: fromLocalInput(form.startsAt),
        endsAt: fromLocalInput(form.endsAt),
        currency: form.currency,
        prizes,
        prizeMessage: form.prizeMessage.trim(),
        status: mode === 'draft' ? 'draft' : 'published',
      };
      if (editing) await patch(`/api/admin/advertisements/${editing.id}`, payload);
      else await post('/api/admin/advertisements', payload);
      toast(t(mode === 'draft' ? 'advert.savedDraft' : 'advert.published'), 'success');
      setEditorOpen(false);
      setEditing(null);
      setSaving('');
      await load();
    } catch (e) {
      const text = errText(e);
      setFormError(text);
      setSaving('');
    }
  }

  async function pauseAd() {
    if (!editing || saving) return;
    setSaving('pause');
    setFormError('');
    try {
      await patch(`/api/admin/advertisements/${editing.id}`, { status: 'paused' });
      toast(t('advert.paused'), 'success');
      setEditorOpen(false);
      setEditing(null);
      setSaving('');
      await load();
    } catch (e) {
      setSaving('');
      setFormError(errText(e));
    }
  }

  async function confirmRemove() {
    if (!confirmDelete || saving) return;
    const target = confirmDelete;
    setSaving('delete');
    try {
      await del(`/api/admin/advertisements/${target.id}`);
      toast(t('advert.deleted'), 'success');
      setConfirmDelete(null);
      if (editing?.id === target.id) closeEditor();
      await load();
    } catch (e) {
      toast(errText(e), 'error');
    } finally {
      setSaving('');
    }
  }

  const pattern = form.prizes.filter((p) => p.enabled).map((p) => p.position).join(',');
  const canPreview = !validateForm(false, false);
  const currentStatus = editing?.status;

  return (
    <div>
      <PageHeader
        title={t('advert.title')}
        subtitle={t('advert.subtitle')}
        icon={<Megaphone size={20} />}
        action={<Button variant="gold" icon={<Plus size={16} />} onClick={openCreate}>{t('advert.createNew')}</Button>}
      />

      {loadError && <ErrorBox text={loadError} onRetry={load} />}

      {loading && (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)}
        </div>
      )}

      {!loading && !loadError && items.length === 0 && (
        <div className="panel p-6">
          <EmptyState
            icon={<Megaphone size={24} />}
            title={t('advert.emptyTitle')}
            text={t('advert.emptyText')}
            action={<Button variant="gold" icon={<Plus size={16} />} onClick={openCreate}>{t('advert.createNew')}</Button>}
          />
        </div>
      )}

      {!loading && !loadError && items.length > 0 && (
        <div className="panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2 text-sm font-bold text-white"><Megaphone size={16} className="text-gold-300" />{t('advert.tableTitle')}</div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-400">
              <span className="chip px-2 py-0.5">{t('advert.status_published')}: {items.filter((a) => a.status === 'published').length}</span>
              <span className="chip px-2 py-0.5">{t('advert.status_scheduled')}: {items.filter((a) => a.status === 'scheduled').length}</span>
              <span className="chip px-2 py-0.5">{t('advert.status_draft')}: {items.filter((a) => a.status === 'draft').length}</span>
            </div>
          </div>
          <div className="overflow-x-auto thin-scrollbar">
            <table className="table-base min-w-[1100px]">
              <thead>
                <tr>
                  <th>{t('advert.colAd')}</th>
                  <th>{t('advert.colCreated')}</th>
                  <th>{t('advert.colStart')}</th>
                  <th>{t('advert.colEnd')}</th>
                  <th>{t('advert.colPrize')}</th>
                  <th>{t('advert.colStatus')}</th>
                  <th className="text-right">{t('advert.colActions')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((ad) => {
                  const enabled = ad.prizes.filter((p) => p.enabled).sort((a, b) => a.position - b.position);
                  return (
                    <tr key={ad.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-gradient-to-br from-violet-900/60 to-ink-900">
                            {ad.bannerUrl
                              ? <img src={ad.bannerUrl} alt="" className="h-full w-full object-cover" draggable={false} />
                              : <div className="flex h-full w-full items-center justify-center text-fuchsia-300/70"><Megaphone size={18} /></div>}
                          </div>
                          <div className="min-w-0">
                            <div className="max-w-[200px] truncate text-sm font-bold text-white" title={ad.title}>{ad.title}</div>
                            <div className="max-w-[200px] truncate text-xs text-slate-400" title={ad.headline}>{ad.headline}</div>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-400">{formatAdDate(ad.createdAt, false)}</td>
                      <td className="whitespace-nowrap text-xs text-slate-300">{formatAdDate(ad.startsAt)}</td>
                      <td className="whitespace-nowrap text-xs text-slate-300">{formatAdDate(ad.endsAt)}</td>
                      <td>
                        <div className="font-tech text-sm font-bold text-gold-200">{formatPrize(ad.totalPrize, ad.currency)}</div>
                        <div className="mt-0.5 max-w-[235px] text-[10px] leading-relaxed text-slate-500">
                          {enabled.map((p) => `${t(`advert.place_${p.position}` as any)}: ${formatPrize(p.amount, ad.currency)}`).join(' · ')}
                        </div>
                      </td>
                      <td><div className="whitespace-nowrap"><StatusPill tone={AD_STATUS_TONE[ad.status]}>{t(`advert.status_${ad.status}` as any)}</StatusPill></div></td>
                      <td>
                        <div className="flex items-center justify-end gap-1.5">
                          <button type="button" onClick={() => openEdit(ad)} title={t('advert.edit')} aria-label={t('advert.edit')}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 transition hover:border-gold-400/50 hover:text-gold-200">
                            <Pencil size={14} />
                          </button>
                          <button type="button" onClick={() => openPreview(ad)} title={t('advert.preview')} aria-label={t('advert.preview')}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 transition hover:border-fuchsia-400/50 hover:text-fuchsia-200">
                            <Eye size={15} />
                          </button>
                          <button type="button" onClick={() => setConfirmDelete(ad)} title={t('advert.delete')} aria-label={t('advert.delete')}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-400/20 bg-red-500/[0.06] text-red-300 transition hover:border-red-400/50 hover:bg-red-500/15">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={editorOpen}
        onClose={closeEditor}
        size="xl"
        panelClassName="mt-auto sm:my-auto"
        title={editing ? t('advert.editTitle') : t('advert.createTitle')}
        footer={(
          <>
            {editing && (
              <Button variant="danger" size="sm" className="mr-auto" icon={<Trash2 size={14} />} disabled={saving !== ''} onClick={() => setConfirmDelete(editing)}>
                {t('advert.delete')}
              </Button>
            )}
            <Button variant="outline" size="sm" icon={<Eye size={14} />} disabled={!canPreview || saving !== ''} onClick={handlePreview}>{t('advert.preview')}</Button>
            <Button variant="outline" size="sm" icon={<Pause size={14} />} disabled={!editing || currentStatus !== 'published' || saving !== ''} loading={saving === 'pause'} onClick={pauseAd}>{t('advert.pause')}</Button>
            <Button variant="subtle" size="sm" icon={<Save size={14} />} disabled={saving !== ''} loading={saving === 'draft'} onClick={() => save('draft')}>{t('advert.saveDraft')}</Button>
            <Button variant="gold" size="sm" icon={<Sparkles size={14} />} disabled={saving !== ''} loading={saving === 'publish'} onClick={() => save('publish')}>{t('advert.publishNow')}</Button>
          </>
        )}
      >
        <div className="space-y-4">
          {formError && <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-200">{formError}</div>}

          <FormSection icon={<Megaphone size={14} />} title={t('advert.campaignSection')}>
            <div className="grid gap-3.5">
              <Field label={t('advert.campaignTitle')}>
                <input className="input" maxLength={80} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="MIRSA CASE Champions Cup" />
              </Field>
              <Field label={t('advert.headline')}>
                <input className="input" maxLength={120} value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} placeholder={t('advert.headlinePlaceholder')} />
              </Field>
              <Field label={t('advert.description')}>
                <textarea className="input min-h-[78px]" maxLength={600} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder={t('advert.descriptionPlaceholder')} />
              </Field>
            </div>
          </FormSection>

          <FormSection icon={<ImageIcon size={14} />} title={t('advert.banner')} hint={t('advert.bannerHint')}>
            <div className="mb-3 flex flex-wrap items-center gap-2.5">
              <button type="button" onClick={() => setGeneratorOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-500 to-violet-500 px-3.5 py-2 text-xs font-extrabold uppercase tracking-[0.08em] text-white shadow-[0_0_26px_-8px_rgba(217,70,239,0.95)] transition hover:brightness-110 active:scale-[0.98]">
                <Sparkles size={14} />{t('advert.generateBanner')}
              </button>
              <span className="max-w-[430px] text-[11px] leading-snug text-slate-500">{t('advert.generateHint')}</span>
            </div>
            {form.bannerPreview ? (
              <div className="relative overflow-hidden rounded-xl border border-white/10">
                <img src={form.bannerPreview} alt="" className="aspect-video w-full object-cover" draggable={false} />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20" />
                <div className="absolute bottom-2 right-2 flex flex-wrap justify-end gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-black/65 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur transition hover:border-gold-400/50">
                    <Upload size={13} />{t('advert.bannerReplace')}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onBannerPick} />
                  </label>
                  <button type="button" onClick={removeBanner} className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/30 bg-black/65 px-3 py-1.5 text-xs font-semibold text-red-200 backdrop-blur transition hover:bg-red-500/20">
                    <X size={13} />{t('advert.bannerRemove')}
                  </button>
                </div>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-black/25 px-4 py-7 text-center transition hover:border-fuchsia-400/50 hover:bg-fuchsia-500/[0.05]">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-fuchsia-500/10 text-fuchsia-300 ring-1 ring-fuchsia-400/25"><Upload size={19} /></span>
                <span className="text-sm font-semibold text-slate-200">{t('advert.bannerChoose')}</span>
                <span className="text-[11px] text-slate-500">{t('advert.bannerHint')}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onBannerPick} />
              </label>
            )}
            {form.bannerMobilePreview && (
              <div className="mt-3 flex items-center gap-3 rounded-xl border border-fuchsia-400/20 bg-fuchsia-500/[0.05] p-2.5">
                <div className="h-20 w-16 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-ink-950">
                  <img src={form.bannerMobilePreview} alt="" className="h-full w-full object-cover" style={{ objectPosition: 'center 35%' }} draggable={false} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-200">{t('advert.mobileBanner')}</div>
                  <div className="mt-0.5 text-[11px] leading-snug text-slate-500">{t('advert.mobileBannerHint')}</div>
                </div>
                <button type="button" onClick={removeMobileBanner} aria-label={t('advert.mobileBannerRemove')}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-400/30 bg-black/40 px-2.5 py-1.5 text-[11px] font-semibold text-red-200 transition hover:bg-red-500/20">
                  <X size={12} />{t('advert.bannerRemove')}
                </button>
              </div>
            )}
          </FormSection>

          <FormSection icon={<CalendarClock size={14} />} title={t('advert.schedule')}>
            <div className="grid gap-3.5 sm:grid-cols-3">
              <Field label={t('advert.startDate')}>
                <input className="input" type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
              </Field>
              <Field label={t('advert.endDate')}>
                <input className="input" type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
              </Field>
              <Field label={t('advert.currency')}>
                <select className="input" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value as AdCurrency })}>
                  <option value="UZS">UZS</option>
                  <option value="USD">USD</option>
                </select>
              </Field>
            </div>
          </FormSection>

          <FormSection icon={<Sparkles size={14} />} title={t('advert.prizes')} hint={t('advert.prizesHint')}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t('advert.positions')}:</span>
              {([
                [1, 'advert.pos1Only'],
                [2, 'advert.pos12'],
                [3, 'advert.pos123'],
              ] as const).map(([n, key]) => (
                <button key={n} type="button" onClick={() => applyPreset(n)}
                  className={clsx('rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition',
                    pattern === (n === 1 ? '1' : n === 2 ? '1,2' : '1,2,3')
                      ? 'border-gold-400/45 bg-gold-400/15 text-gold-200'
                      : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-white')}>
                  {t(key)}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              {form.prizes.map((p) => (
                <div key={p.position} className={clsx('grid grid-cols-[1fr_auto] items-center gap-3 rounded-xl border px-3 py-2.5 transition sm:grid-cols-[1.15fr_1fr]', p.enabled ? 'border-gold-400/20 bg-gold-400/[0.04]' : 'border-white/[0.06] bg-black/20 opacity-70')}>
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <input type="checkbox" className="h-4 w-4 accent-gold-400" checked={p.enabled} disabled={p.position === 1} onChange={(e) => togglePrize(p.position, e.target.checked)} />
                    <span className="font-display text-xs font-bold tracking-wide text-white">{t(`advert.place_${p.position}` as any)}</span>
                  </label>
                  <div className="relative">
                    <input className="input pr-14 font-tech font-bold disabled:cursor-not-allowed disabled:opacity-50" type="number" min={1} step={1} inputMode="numeric"
                      placeholder={p.position === 1 ? '5000000' : '0'} value={p.amount} disabled={!p.enabled}
                      aria-label={`${t(`advert.place_${p.position}` as any)} — ${t('advert.amount')}`}
                      onChange={(e) => setPrizeAmount(p.position, e.target.value)} />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gold-300/70">{form.currency}</span>
                  </div>
                </div>
              ))}
            </div>
          </FormSection>

          <FormSection icon={<Megaphone size={14} />} title={t('advert.promoMessage')}>
            <textarea className="input min-h-[72px]" maxLength={400} aria-label={t('advert.promoMessage')} value={form.prizeMessage} onChange={(e) => setForm({ ...form, prizeMessage: e.target.value })} placeholder={t('advert.promoPlaceholder')} />
          </FormSection>

          <Field label={t('advert.status')} hint={t('advert.statusHint')}>
            <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-black/25 px-3.5 py-3">
              <StatusPill tone={currentStatus ? AD_STATUS_TONE[currentStatus] : 'slate'}>
                {t(`advert.status_${currentStatus || 'draft'}` as any)}
              </StatusPill>
              <span className="text-xs text-slate-500">{editing ? t('advert.statusHint') : t('advert.statusHintNew')}</span>
            </div>
          </Field>
        </div>
      </Modal>

      <AdPreviewModal ad={preview} open={previewOpen} onClose={() => setPreviewOpen(false)} />

      <BannerGenerator
        open={generatorOpen}
        onClose={() => setGeneratorOpen(false)}
        initialHeadline={form.headline}
        initialPrizes={form.prizes.map((p) => ({ position: p.position, enabled: p.enabled, amount: Math.max(0, Math.round(Number(p.amount) || 0)) }))}
        currency={form.currency}
        existingAd={!!editing}
        onSave={saveGeneratedBanner}
      />

      <ConfirmDialog
        open={!!confirmDelete}
        title={t('advert.confirmDeleteTitle')}
        text={confirmDelete ? t('advert.confirmDeleteText', { title: confirmDelete.title }) : ''}
        confirmLabel={t('advert.delete')}
        danger
        loading={saving === 'delete'}
        onConfirm={confirmRemove}
        onCancel={() => { if (saving !== 'delete') setConfirmDelete(null); }}
      />
    </div>
  );
}
