import { useCallback, useEffect, useState } from 'react';
import { Flag, Store, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { del, get, post } from '../../lib/api';
import { useErr } from '../../lib/useError';
import { fmtDateTime, num, timeAgo } from '../../lib/format';
import { RARITY_HEX } from '../../lib/constants';
import { Button, ErrorBox, Field, Modal, Pagination, Skeleton } from '../../components/ui';

const LIMIT = 20;

interface LRow { id: number; price: number; status: string; createdAt: number; soldAt: number | null; itemName: string; rarity: string; baseValue: number; seller: string; buyer: string | null; inventoryId: number }

export function AdminMarket() {
  const { t, lang } = useT();
  const errText = useErr();
  const toast = useApp((s) => s.toast);
  const [status, setStatus] = useState<'active' | 'sold' | 'cancelled'>('active');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<LRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const res = await get<{ items: LRow[]; total: number }>(`/api/admin/listings?status=${status}&page=${page}&limit=${LIMIT}`); setItems(res.items); setTotal(res.total); }
    catch (e) { setError(errText(e)); } finally { setLoading(false); }
  }, [status, page, errText]);
  useEffect(() => { load(); }, [load]);

  async function cancel(id: number) {
    setBusy(id);
    try { await del(`/api/admin/listings/${id}`); toast(t('admin.listingCancelled'), 'success'); load(); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(null); }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
          {(['active', 'sold', 'cancelled'] as const).map((s) => (
            <button key={s} onClick={() => { setStatus(s); setPage(1); }} className={clsx('rounded-lg px-3.5 py-1.5 text-xs font-bold transition', status === s ? 'bg-gold-400/15 text-gold-300' : 'text-slate-400 hover:text-white')}>{t(`trades.status.${s}` as any)}</button>
          ))}
        </div>
        <span className="flex items-center gap-1.5 text-xs text-slate-500"><Store size={13} />{total} {t('market.listings')}</span>
      </div>
      {error && <ErrorBox text={error} onRetry={load} />}
      <div className="panel overflow-hidden">
        {loading ? <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div> : (
          <div className="overflow-x-auto thin-scrollbar">
            <table className="table-base min-w-[820px]">
              <thead><tr>
                <th>ID</th><th>{t('admin.item')}</th><th>{t('admin.rarity')}</th><th className="text-right">{t('admin.baseValue')}</th><th className="text-right">{t('admin.price')}</th>
                <th>{t('admin.seller')}</th><th>{t('admin.buyer')}</th><th>{t('admin.date')}</th><th />
              </tr></thead>
              <tbody>
                {items.map((l) => (
                  <tr key={l.id}>
                    <td className="font-tech text-slate-500">#{l.id}</td>
                    <td className="max-w-[220px] truncate font-semibold text-white">{l.itemName}</td>
                    <td><span className="text-xs font-bold" style={{ color: RARITY_HEX[l.rarity as keyof typeof RARITY_HEX] }}>{t(`rarity.${l.rarity}` as any)}</span></td>
                    <td className="text-right font-tech text-slate-400">{num(l.baseValue)}</td>
                    <td className="text-right font-tech font-bold text-gold-200">{num(l.price)}</td>
                    <td className="text-slate-300">{l.seller}</td>
                    <td className="text-slate-400">{l.buyer || '—'}</td>
                    <td className="whitespace-nowrap text-xs text-slate-400">{fmtDateTime(l.soldAt || l.createdAt, lang)}</td>
                    <td className="text-right">{l.status === 'active' && <Button size="xs" variant="danger" loading={busy === l.id} onClick={() => cancel(l.id)} icon={<Trash2 size={12} />}>{t('market.cancelListing')}</Button>}</td>
                  </tr>
                ))}
                {items.length === 0 && <tr><td colSpan={9} className="py-10 text-center text-sm text-slate-500">{t('market.empty')}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-white/[0.06] px-4 py-3"><Pagination page={page} limit={LIMIT} total={total} onPage={setPage} /></div>
      </div>
    </div>
  );
}

interface RRow {
  id: number; reason: string; details: string; status: string; createdAt: number; resolvedAt: number | null; note: string;
  reporter: { id: number; username: string }; target: { id: number; username: string } | null; resolver: string | null;
}

export function AdminReports() {
  const { t, lang } = useT();
  const errText = useErr();
  const toast = useApp((s) => s.toast);
  const [status, setStatus] = useState<'open' | 'resolved' | 'dismissed'>('open');
  const [items, setItems] = useState<RRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [resolve, setResolve] = useState<{ r: RRow; status: 'resolved' | 'dismissed' } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setItems((await get<{ items: RRow[] }>(`/api/admin/reports?status=${status}`)).items); }
    catch (e) { setError(errText(e)); } finally { setLoading(false); }
  }, [status, errText]);
  useEffect(() => { load(); }, [load]);

  async function submit() {
    if (!resolve) return;
    setBusy(true);
    try {
      await post(`/api/admin/reports/${resolve.r.id}/resolve`, { status: resolve.status, note: note.trim() });
      toast(t('admin.reportClosed'), 'success'); setResolve(null); setNote(''); load();
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-1 rounded-xl border border-white/10 bg-black/30 p-1 sm:w-fit">
        {(['open', 'resolved', 'dismissed'] as const).map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={clsx('flex-1 rounded-lg px-4 py-1.5 text-xs font-bold transition sm:flex-none', status === s ? 'bg-gold-400/15 text-gold-300' : 'text-slate-400 hover:text-white')}>{t(`admin.report_${s}` as any)}</button>
        ))}
      </div>
      {error && <ErrorBox text={error} onRetry={load} />}
      {loading && <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>}
      {!loading && !error && items.length === 0 && <div className="panel px-6 py-12 text-center text-sm text-slate-500"><Flag size={26} className="mx-auto mb-2 text-slate-600" />{t('admin.noReports')}</div>}
      <div className="space-y-2.5">
        {items.map((r) => (
          <div key={r.id} className="panel p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="chip border-red-400/30 px-2 py-0.5 text-[10px] font-bold uppercase text-red-300">{t(`profile.reason.${r.reason}` as any) === `profile.reason.${r.reason}` ? r.reason : t(`profile.reason.${r.reason}` as any)}</span>
                  <span className="text-slate-400">{t('profile.reportBy')} <b className="text-white">{r.reporter.username}</b></span>
                  {r.target && <span className="text-slate-400">{t('admin.against')} <b className="text-gold-300">{r.target.username}</b> <span className="text-slate-500">#{r.target.id}</span></span>}
                  <span className="text-[11px] text-slate-500">{timeAgo(r.createdAt, lang)}</span>
                </div>
                {r.details && <p className="mt-2 whitespace-pre-wrap rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-sm text-slate-300">{r.details}</p>}
                {r.status !== 'open' && <p className="mt-2 text-xs text-slate-400">{t('admin.resolvedBy', { name: r.resolver || '—' })} · {r.resolvedAt ? fmtDateTime(r.resolvedAt, lang) : ''}{r.note ? ` · ${t('admin.note')}: ${r.note}` : ''}</p>}
              </div>
              {r.status === 'open' && (
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant="outline" onClick={() => { setResolve({ r, status: 'dismissed' }); setNote(''); }}>{t('admin.dismiss')}</Button>
                  <Button size="sm" variant="gold" onClick={() => { setResolve({ r, status: 'resolved' }); setNote(''); }}>{t('admin.resolve')}</Button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <Modal open={!!resolve} onClose={() => setResolve(null)} title={resolve?.status === 'resolved' ? t('admin.resolve') : t('admin.dismiss')} size="sm"
        footer={<><Button variant="ghost" onClick={() => setResolve(null)}>{t('common.cancel')}</Button><Button variant={resolve?.status === 'resolved' ? 'gold' : 'danger'} loading={busy} onClick={submit}>{t('common.confirm')}</Button></>}>
        <Field label={t('admin.resolutionNote')}><textarea className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </Modal>
    </div>
  );
}
