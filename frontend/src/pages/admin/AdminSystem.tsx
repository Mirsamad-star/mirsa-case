import { useCallback, useEffect, useState } from 'react';
import { FileText, Megaphone, Plus, Save, ShieldAlert, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import { useT, LANGS } from '../../i18n';
import { useApp } from '../../store/app';
import { del, get, patch, post } from '../../lib/api';
import { useErr } from '../../lib/useError';
import { fmtDateTime, num } from '../../lib/format';
import { RARITIES, RARITY_HEX } from '../../lib/constants';
import { Button, ErrorBox, Field, Pagination, SectionTitle, Skeleton } from '../../components/ui';

/* ---------------- Announcements ---------------- */

interface Ann { id: number; title: Record<string, string>; body: Record<string, string>; active: boolean; createdAt: number }

export function AdminAnnouncements() {
  const { t, lang } = useT();
  const toast = useApp((s) => s.toast);
  const [items, setItems] = useState<Ann[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState({ title: { uz: '', ru: '', en: '' }, body: { uz: '', ru: '', en: '' }, active: true });

  const load = useCallback(async () => {
    setLoading(true);
    try { setItems((await get<{ items: Ann[] }>('/api/admin/announcements')).items); }
    catch { toast(t('errors.SERVER_ERROR'), 'error'); } finally { setLoading(false); }
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  const valid = form.title.uz.trim() && form.title.ru.trim() && form.title.en.trim() && form.body.uz.trim() && form.body.ru.trim() && form.body.en.trim();

  async function create() {
    setBusy('create');
    try {
      await post('/api/admin/announcements', { title: form.title, body: form.body, active: form.active });
      toast(t('admin.saved'), 'success');
      setForm({ title: { uz: '', ru: '', en: '' }, body: { uz: '', ru: '', en: '' }, active: true });
      load();
    } catch { toast(t('errors.SERVER_ERROR'), 'error'); } finally { setBusy(''); }
  }
  async function toggle(a: Ann) {
    setBusy(`t-${a.id}`);
    try { await patch(`/api/admin/announcements/${a.id}`, { active: !a.active }); load(); }
    catch { toast(t('errors.SERVER_ERROR'), 'error'); } finally { setBusy(''); }
  }
  async function remove(id: number) {
    setBusy(`d-${id}`);
    try { await del(`/api/admin/announcements/${id}`); toast(t('admin.saved'), 'success'); load(); }
    catch { toast(t('errors.SERVER_ERROR'), 'error'); } finally { setBusy(''); }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
      <div className="panel h-fit p-5">
        <SectionTitle title={<span className="flex items-center gap-2"><Megaphone size={17} className="text-gold-300" />{t('admin.newAnnouncement')}</span>} />
        <div className="space-y-4">
          {LANGS.map((l) => (
            <div key={l.code} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gold-300">{l.label}</div>
              <input className="input mb-2" maxLength={120} placeholder={t('admin.annTitle')} value={(form.title as any)[l.code]} onChange={(e) => setForm({ ...form, title: { ...form.title, [l.code]: e.target.value } })} />
              <textarea className="input" maxLength={1500} placeholder={t('admin.annBody')} value={(form.body as any)[l.code]} onChange={(e) => setForm({ ...form, body: { ...form.body, [l.code]: e.target.value } })} />
            </div>
          ))}
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-200">
            <input type="checkbox" className="h-4 w-4 accent-gold-400" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />{t('admin.publishNow')}
          </label>
          <Button variant="gold" loading={busy === 'create'} disabled={!valid} onClick={create} icon={<Plus size={15} />}>{t('admin.publish')}</Button>
        </div>
      </div>

      <div className="space-y-2.5">
        <p className="text-sm text-slate-400">{t('admin.announcementsHint')}</p>
        {loading && <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>}
        {!loading && items.length === 0 && <div className="panel px-6 py-10 text-center text-sm text-slate-500">{t('notif.empty')}</div>}
        {items.map((a) => (
          <div key={a.id} className={clsx('panel p-4', !a.active && 'opacity-65')}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-bold text-white">{a.title[lang] || a.title.uz || a.title.en}</span>
                  {a.active ? <span className="chip border-emerald-400/25 px-2 py-0.5 text-[10px] text-emerald-300">{t('admin.active')}</span> : <span className="chip px-2 py-0.5 text-[10px] text-slate-400">{t('admin.inactive')}</span>}
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-300">{a.body[lang] || a.body.uz || a.body.en}</p>
                <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-slate-500">{LANGS.map((l) => <span key={l.code} className="rounded bg-white/[0.04] px-1.5 py-0.5">{l.code}: {a.title[l.code]}</span>)}<span>· {fmtDateTime(a.createdAt, lang)}</span></div>
              </div>
              <div className="flex shrink-0 flex-col gap-1.5">
                <Button size="xs" variant="outline" loading={busy === `t-${a.id}`} onClick={() => toggle(a)}>{a.active ? t('admin.deactivate') : t('admin.activate')}</Button>
                <Button size="xs" variant="ghost" className="text-red-300" loading={busy === `d-${a.id}`} onClick={() => remove(a.id)} icon={<Trash2 size={12} />}>{t('common.delete')}</Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Settings ---------------- */

interface Settings {
  initial_balance: number; daily_bonus: number; daily_bonus_streak_step: number; daily_bonus_streak_max: number;
  bot_multipliers: Record<string, number>; market_fee_percent: number; bot_resale_markup: number;
  min_listing_price_multiplier: number; max_listing_price_multiplier: number; languages: string[];
  registration_open: boolean; announcements_banner: boolean;
}

export function AdminSettings() {
  const { t } = useT();
  const toast = useApp((s) => s.toast);
  const [s, setS] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { const res = await get<{ settings: Settings }>('/api/admin/settings'); setS({ ...res.settings, languages: res.settings.languages || ['uz', 'ru', 'en'], bot_multipliers: res.settings.bot_multipliers || {} }); }
    catch { setError('SERVER_ERROR'); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save() {
    if (!s) return;
    setBusy(true);
    try {
      const res = await patch<{ settings: Settings }>('/api/admin/settings', s);
      setS(res.settings);
      toast(t('admin.saved'), 'success');
    } catch (e: any) { toast(e?.code && t(`errors.${e.code}` as any) !== `errors.${e.code}` ? t(`errors.${e.code}` as any) : t('errors.SERVER_ERROR'), 'error'); } finally { setBusy(false); }
  }

  if (error) return <ErrorBox text={t('errors.SERVER_ERROR')} onRetry={load} />;
  if (!s) return <div className="grid gap-4 lg:grid-cols-2">{Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-80" />)}</div>;

  const numField = (key: keyof Settings, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <input className="input font-tech" type="number" value={String(s[key])} onChange={(e) => setS({ ...s, [key]: e.target.value === '' ? 0 : Number(e.target.value) })} />
    </Field>
  );
  const maxMult = Math.max(0.05, ...RARITIES.map((r) => s.bot_multipliers[r] ?? 0.6));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="panel p-5">
          <SectionTitle title={t('admin.economySettings')} />
          <div className="grid gap-3 sm:grid-cols-2">
            {numField('initial_balance', t('admin.initialBalance'), t('admin.initialBalanceHint'))}
            {numField('daily_bonus', t('admin.dailyBonus'), t('admin.dailyBonusHint'))}
            {numField('daily_bonus_streak_step', t('admin.streakStep'))}
            {numField('daily_bonus_streak_max', t('admin.streakMax'))}
            {numField('bot_resale_markup', t('admin.resaleMarkup'), t('admin.resaleMarkupHint'))}
            {numField('market_fee_percent', t('admin.feePercent'))}
            {numField('min_listing_price_multiplier', t('admin.minPriceMult'))}
            {numField('max_listing_price_multiplier', t('admin.maxPriceMult'))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="panel p-5">
            <SectionTitle title={t('admin.botMultipliers')} subtitle={t('admin.botMultipliersHint')} />
            <div className="space-y-3">
              {RARITIES.map((r) => {
                const v = s.bot_multipliers[r] ?? 0.6;
                return (
                  <div key={r} className="flex items-center gap-3">
                    <span className="w-28 shrink-0 text-xs font-bold" style={{ color: RARITY_HEX[r] }}>{t(`rarity.${r}` as any)}</span>
                    <input type="range" min={0.05} max={1} step={0.01} value={v} className="h-1.5 flex-1 accent-gold-400"
                      onChange={(e) => setS({ ...s, bot_multipliers: { ...s.bot_multipliers, [r]: Number(e.target.value) } })} />
                    <input className="input w-20 py-1 text-right font-tech text-xs" type="number" min={0.05} max={1} step={0.01} value={v}
                      onChange={(e) => setS({ ...s, bot_multipliers: { ...s.bot_multipliers, [r]: Number(e.target.value) } })} />
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[11px] text-slate-500">{t('admin.botOfferHint', { max: Math.round(maxMult * 100) })}</p>
          </div>

          <div className="panel p-5">
            <SectionTitle title={t('admin.systemSettings')} />
            <div className="space-y-3">
              <div>
                <span className="label">{t('settings.language')}</span>
                <div className="flex flex-wrap gap-2">
                  {LANGS.map((l) => {
                    const on = s.languages.includes(l.code);
                    const locked = l.code === 'uz';
                    return (
                      <button key={l.code} disabled={locked} onClick={() => setS({ ...s, languages: on ? s.languages.filter((x) => x !== l.code) : [...s.languages, l.code] })}
                        className={clsx('rounded-xl border px-3.5 py-2 text-sm font-bold transition disabled:cursor-not-allowed', on ? 'border-gold-400/60 bg-gold-400/12 text-gold-200' : 'border-white/10 text-slate-400 opacity-60')}>
                        {l.label}{locked ? ' 🔒' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-sm font-semibold text-slate-200">
                <span>{t('admin.registrationOpen')}</span>
                <input type="checkbox" className="h-4 w-4 accent-gold-400" checked={s.registration_open} onChange={(e) => setS({ ...s, registration_open: e.target.checked })} />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-sm font-semibold text-slate-200">
                <span>{t('admin.announcementsBanner')}</span>
                <input type="checkbox" className="h-4 w-4 accent-gold-400" checked={s.announcements_banner} onChange={(e) => setS({ ...s, announcements_banner: e.target.checked })} />
              </label>
            </div>
          </div>
        </div>
      </div>
      <div className="sticky bottom-4 flex justify-end">
        <Button variant="gold" size="lg" loading={busy} onClick={save} icon={<Save size={17} />}>{t('admin.saveSettings')}</Button>
      </div>
    </div>
  );
}

/* ---------------- Logs ---------------- */

interface LogRow { id: number; action: string; targetType: string | null; targetId: string | null; admin: string; adminId: number; details: any; createdAt: number }
const LOG_LIMIT = 30;

export function AdminLogs() {
  const { t, lang } = useT();
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<LogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try { const res = await get<{ items: LogRow[]; total: number }>(`/api/admin/logs?page=${page}&limit=${LOG_LIMIT}`); setItems(res.items); setTotal(res.total); }
    catch { /* keep old */ } finally { setLoading(false); }
  }, [page]);
  useEffect(() => { load(); }, [load]);

  const filtered = q.trim() ? items.filter((l) => `${l.action} ${l.admin} ${l.targetType} ${l.targetId}`.toLowerCase().includes(q.trim().toLowerCase())) : items;

  return (
    <div className="space-y-4">
      <div className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 text-sm text-slate-300"><FileText size={16} className="text-gold-300" /><b className="text-white">{num(total)}</b> {t('admin.logsTotal')}</p>
        <input className="input sm:w-72" placeholder={t('admin.filterLogs')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="panel overflow-hidden">
        {loading ? <div className="space-y-2 p-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div> : (
          <div className="overflow-x-auto thin-scrollbar">
            <table className="table-base min-w-[760px]">
              <thead><tr><th>{t('admin.date')}</th><th>{t('admin.action')}</th><th>{t('admin.admin')}</th><th>{t('admin.target')}</th><th>{t('admin.details')}</th></tr></thead>
              <tbody>
                {filtered.map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap text-xs text-slate-400">{fmtDateTime(l.createdAt, lang)}</td>
                    <td><span className="rounded-md bg-gold-400/10 px-2 py-0.5 font-mono text-xs font-bold text-gold-300">{l.action}</span></td>
                    <td className="font-semibold text-slate-200">{l.admin}</td>
                    <td className="font-mono text-xs text-slate-400">{l.targetType || '—'}{l.targetId ? ` #${l.targetId}` : ''}</td>
                    <td className="max-w-[380px] truncate font-mono text-[11px] text-slate-500" title={JSON.stringify(l.details)}>{Object.keys(l.details || {}).length ? JSON.stringify(l.details) : '—'}</td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-sm text-slate-500">{t('admin.noLogs')}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-white/[0.06] px-4 py-3"><Pagination page={page} limit={LOG_LIMIT} total={total} onPage={setPage} /></div>
      </div>
    </div>
  );
}

/* ---------------- Security ---------------- */

interface SecData { attempts: { id: number; username: string; ip: string; success: boolean; createdAt: number }[]; failed24h: number; success24h: number; recentAdminLogs: number; openReports: number }

export function AdminSecurity() {
  const { t, lang } = useT();
  const [d, setD] = useState<SecData | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => { setError(''); try { setD(await get<SecData>('/api/admin/security')); } catch { setError('SERVER_ERROR'); } }, []);
  useEffect(() => { load(); const timer = window.setInterval(load, 15000); return () => window.clearInterval(timer); }, [load]);

  if (error) return <ErrorBox text={t('errors.SERVER_ERROR')} onRetry={load} />;
  if (!d) return <div className="space-y-3"><div className="grid gap-3 sm:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-72" /></div>;

  const cards = [
    { label: t('admin.failed24h'), value: d.failed24h, tone: d.failed24h > 10 ? 'text-red-300' : 'text-slate-200' },
    { label: t('admin.success24h'), value: d.success24h, tone: 'text-emerald-300' },
    { label: t('admin.adminActions24h'), value: d.recentAdminLogs, tone: 'text-gold-300' },
    { label: t('admin.openReports'), value: d.openReports, tone: d.openReports > 0 ? 'text-red-300' : 'text-slate-200' },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="panel flex items-center gap-3 p-4">
            <ShieldAlert size={20} className="shrink-0 text-gold-300" />
            <div><div className="font-tech text-2xl font-black leading-none {c.tone}"><span className={c.tone}>{num(c.value)}</span></div><div className="mt-1 text-[11px] text-slate-400">{c.label}</div></div>
          </div>
        ))}
      </div>
      <div className="panel overflow-hidden">
        <div className="border-b border-white/[0.06] px-4 py-3 text-sm font-bold text-white">{t('admin.loginAttempts')}</div>
        <div className="max-h-[520px] overflow-y-auto thin-scrollbar">
          <table className="table-base min-w-[560px]">
            <thead className="sticky top-0 z-10 bg-ink-900"><tr><th>{t('admin.date')}</th><th>{t('admin.username')}</th><th>IP</th><th>{t('admin.result')}</th></tr></thead>
            <tbody>
              {d.attempts.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap text-xs text-slate-400">{fmtDateTime(a.createdAt, lang)}</td>
                  <td className="font-mono text-xs text-slate-200">{a.username || '—'}</td>
                  <td className="font-mono text-xs text-slate-400">{a.ip}</td>
                  <td>{a.success ? <span className="chip border-emerald-400/25 px-2 py-0.5 text-[10px] text-emerald-300">{t('admin.success')}</span> : <span className="chip border-red-400/25 px-2 py-0.5 text-[10px] text-red-300">{t('admin.failed')}</span>}</td>
                </tr>
              ))}
              {d.attempts.length === 0 && <tr><td colSpan={4} className="py-10 text-center text-sm text-slate-500">{t('admin.noAttempts')}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
