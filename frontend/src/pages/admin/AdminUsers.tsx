import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Coins, Search, ShieldCheck, ShieldOff, UserCog, Users } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { get, post, qs } from '../../lib/api';
import { useErr } from '../../lib/useError';
import { fmtDateTime, num, timeAgo } from '../../lib/format';
import { RARITY_HEX } from '../../lib/constants';
import { Avatar, Button, ErrorBox, Field, Modal, Pagination, Skeleton } from '../../components/ui';

const LIMIT = 20;

interface AdminUser {
  id: number; username: string; email: string; avatar: string; avatarBg: string; level: number; role: string; adminCode?: string;
  credits: number; suspended: boolean; suspendReason?: string; itemCount: number; collectionValue: number; openings: number;
  lastSeen: number | null; createdAt: number; online: boolean; emailVerified: boolean; xp: number;
}
interface Detail {
  user: AdminUser;
  stats: { credits: number; items: number; collectionValue: number; casesOpened: number; trades: number; listings: number; friends: number; dailyTotal: number; dailyCount: number };
  transactions: { id: number; type: string; amount: number; balanceAfter: number; createdAt: number; meta: any }[];
  inventory: { id: number; name: string; rarity: any; baseValue: number; category: string; listed: boolean; locked: boolean }[];
}

export function AdminUsers() {
  const { t, lang } = useT();
  const errText = useErr();
  const me = useApp((s) => s.user)!;
  const toast = useApp((s) => s.toast);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [term, setTerm] = useState(params.get('q') || '');
  const [filter, setFilter] = useState<'all' | 'active' | 'suspended' | 'admin'>('all');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => { setTerm(q.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(id);
  }, [q]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await get<{ items: AdminUser[]; total: number }>(`/api/admin/users${qs({ q: term, filter: filter === 'all' ? '' : filter, page, limit: LIMIT })}`);
      setItems(res.items); setTotal(res.total);
    } catch (e) { setError(errText(e)); } finally { setLoading(false); }
  }, [term, filter, page, errText]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (params.get('q') !== null) { setQ(params.get('q') || ''); setParams({}, { replace: true }); } /* eslint-disable-next-line */ }, []);

  return (
    <div className="space-y-4">
      <div className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input className="input pl-9" placeholder={t('admin.searchUsers')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
          {(['all', 'active', 'suspended', 'admin'] as const).map((f) => (
            <button key={f} onClick={() => { setFilter(f); setPage(1); }} className={clsx('rounded-lg px-3 py-1.5 text-xs font-bold transition', filter === f ? 'bg-gold-400/15 text-gold-300' : 'text-slate-400 hover:text-white')}>{t(`admin.filter_${f}` as any)}</button>
          ))}
        </div>
      </div>

      {error && <ErrorBox text={error} onRetry={load} />}
      <div className="panel overflow-hidden">
        {loading ? <div className="space-y-2 p-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div> : (
          <div className="overflow-x-auto thin-scrollbar">
            <table className="table-base min-w-[860px]">
              <thead><tr>
                <th>ID</th><th>{t('leaderboard.player')}</th><th>{t('settings.email')}</th><th className="text-right">{t('nav.credits')}</th>
                <th className="text-right">{t('profile.items')}</th><th className="text-right">{t('profile.casesOpened')}</th><th>{t('admin.status')}</th><th>{t('admin.lastSeen')}</th>
              </tr></thead>
              <tbody>
                {items.map((u) => (
                  <tr key={u.id} onClick={() => setSelected(u.id)} className="cursor-pointer transition hover:bg-white/[0.03]">
                    <td className="font-tech text-slate-400">#{u.id}</td>
                    <td><span className="flex items-center gap-2.5"><Avatar username={u.username} avatar={u.avatar} avatarBg={u.avatarBg} size={28} online={u.online} /><span className="font-semibold text-white">{u.username}</span>{u.role === 'admin' && <span className="chip border-gold-400/40 px-1.5 py-0.5 text-[9px] text-gold-300">{t('admin.filter_admin')}</span>}</span></td>
                    <td className="max-w-[200px] truncate text-slate-400">{u.email}</td>
                    <td className="text-right font-tech font-semibold text-gold-200">{num(u.credits)}</td>
                    <td className="text-right font-tech text-slate-300">{num(u.itemCount)}</td>
                    <td className="text-right font-tech text-slate-300">{num(u.openings)}</td>
                    <td>{u.suspended ? <span className="chip border-red-400/30 px-2 py-0.5 text-[10px] text-red-300">{t('admin.status_suspended')}</span> : u.online ? <span className="chip border-emerald-400/30 px-2 py-0.5 text-[10px] text-emerald-300">{t('chat.online')}</span> : <span className="chip px-2 py-0.5 text-[10px] text-slate-400">{t('chat.offline')}</span>}</td>
                    <td className="text-xs text-slate-400">{u.lastSeen ? timeAgo(u.lastSeen, lang) : '—'}</td>
                  </tr>
                ))}
                {items.length === 0 && <tr><td colSpan={8} className="py-10 text-center text-sm text-slate-500">{t('trades.noUsers')}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-white/[0.06] px-4 py-3"><Pagination page={page} limit={LIMIT} total={total} onPage={setPage} /></div>
      </div>

      {selected !== null && <UserDetailModal userId={selected} onClose={() => setSelected(null)} onChanged={load} meId={me.id} />}
    </div>
  );
}

function UserDetailModal({ userId, onClose, onChanged, meId }: { userId: number; onClose: () => void; onChanged: () => void; meId: number }) {
  const { t, lang } = useT();
  const errText = useErr();
  const toast = useApp((s) => s.toast);
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [tab, setTab] = useState<'tx' | 'inv'>('tx');

  const load = useCallback(async () => {
    try { setD(await get<Detail>(`/api/admin/users/${userId}`)); setError(''); } catch (e) { setError(errText(e)); }
  }, [userId, errText]);
  useEffect(() => { load(); }, [load]);

  async function adjust() {
    const n = Number(amount);
    if (!Number.isFinite(n) || n === 0 || !Number.isInteger(n)) { toast(t('admin.invalidAmount'), 'error'); return; }
    setBusy('bal');
    try {
      await post(`/api/admin/users/${userId}/balance`, { amount: n, note: note.trim() });
      toast(t('admin.balanceAdjusted'), 'success');
      setAmount(''); setNote('');
      await load(); onChanged();
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function setSuspend(suspend: boolean) {
    setBusy('susp');
    try {
      await post(`/api/admin/users/${userId}/suspend`, { suspend, reason: reason.trim() });
      toast(suspend ? t('admin.suspended') : t('admin.reactivated'), 'success');
      setSuspendOpen(false); setReason('');
      await load(); onChanged();
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function toggleRole() {
    if (!d) return;
    setBusy('role');
    try {
      await post(`/api/admin/users/${userId}/role`, { role: d.user.role === 'admin' ? 'user' : 'admin' });
      toast(t('admin.roleChanged'), 'success');
      await load(); onChanged();
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }

  return (
    <Modal open onClose={onClose} title={d ? `${t('admin.userDetails')} · ${d.user.username}` : t('admin.userDetails')} size="lg">
      {error && <ErrorBox text={error} onRetry={load} />}
      {!d ? <div className="space-y-3"><Skeleton className="h-20" /><Skeleton className="h-40" /></div> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
            <Avatar username={d.user.username} avatar={d.user.avatar} avatarBg={d.user.avatarBg} size={52} online={d.user.online} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-lg font-bold text-white">{d.user.username}</span>
                <span className="text-xs text-slate-500">#{d.user.id}</span>
                {d.user.adminCode && <span className="chip border-gold-400/40 px-2 py-0.5 text-[10px] text-gold-300">{d.user.adminCode}</span>}
                {d.user.role === 'admin' && <span className="chip border-gold-400/40 px-2 py-0.5 text-[10px] text-gold-300">{t('admin.filter_admin')}</span>}
                {d.user.suspended && <span className="chip border-red-400/30 px-2 py-0.5 text-[10px] text-red-300">{t('admin.status_suspended')}</span>}
              </div>
              <div className="text-xs text-slate-400">{d.user.email} · {t('common.level')} {d.user.level} · {num(d.user.xp)} XP · {t('auth.memberSince')} {fmtDateTime(d.user.createdAt, lang)}</div>
              {d.user.suspended && d.user.suspendReason && <div className="mt-1 text-xs text-red-300">{t('admin.suspendReason')}: {d.user.suspendReason}</div>}
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{t('nav.credits')}</div>
              <div className="font-tech text-2xl font-black text-gold-300">{num(d.stats.credits)}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              [t('profile.items'), num(d.stats.items)], [t('profile.collectionValue'), num(d.stats.collectionValue)],
              [t('profile.casesOpened'), num(d.stats.casesOpened)], [t('profile.trades'), num(d.stats.trades)],
              [t('profile.listings'), num(d.stats.listings)], [t('profile.friends'), num(d.stats.friends)],
              [t('admin.dailyClaims'), num(d.stats.dailyCount)], [t('admin.dailyTotal'), num(d.stats.dailyTotal)],
            ].map(([l, v]) => (
              <div key={l} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">{l}</div>
                <div className="font-tech text-base font-bold text-white">{v}</div>
              </div>
            ))}
          </div>

          {/* Balance adjust */}
          <div className="rounded-xl border border-gold-400/25 bg-gold-400/[0.05] p-3.5">
            <p className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gold-300"><Coins size={14} />{t('admin.adjustBalance')}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input className="input sm:w-36" type="number" step={1} placeholder={t('admin.amountPlaceholder')} value={amount} onChange={(e) => setAmount(e.target.value)} />
              <input className="input flex-1" maxLength={200} placeholder={t('admin.notePlaceholder')} value={note} onChange={(e) => setNote(e.target.value)} />
              <Button variant="gold" loading={busy === 'bal'} onClick={adjust}>{t('admin.apply')}</Button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[100, 500, 1000, 5000].map((n) => (
                <button key={n} onClick={() => setAmount(String(n))} className="rounded-md border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[11px] font-bold text-emerald-300 transition hover:bg-emerald-400/20">+{n}</button>
              ))}
              {[100, 500, 1000].map((n) => (
                <button key={`m${n}`} onClick={() => setAmount(String(-n))} className="rounded-md border border-red-400/25 bg-red-400/10 px-2 py-0.5 text-[11px] font-bold text-red-300 transition hover:bg-red-400/20">−{n}</button>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            {d.user.role !== 'admin' && (
              d.user.suspended
                ? <Button variant="outline" size="sm" loading={busy === 'susp'} onClick={() => setSuspend(false)} icon={<ShieldCheck size={15} />}>{t('admin.reactivate')}</Button>
                : <Button variant="danger" size="sm" onClick={() => setSuspendOpen(true)} icon={<ShieldOff size={15} />}>{t('admin.suspend')}</Button>
            )}
            {d.user.id !== meId && (
              <Button variant="outline" size="sm" loading={busy === 'role'} onClick={toggleRole} icon={<UserCog size={15} />}>{d.user.role === 'admin' ? t('admin.makeUser') : t('admin.makeAdmin')}</Button>
            )}
          </div>

          {suspendOpen && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/[0.06] p-3.5">
              <Field label={t('admin.suspendReason')}>
                <input className="input" maxLength={300} placeholder={t('admin.suspendReasonPlaceholder')} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
              <div className="mt-3 flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setSuspendOpen(false)}>{t('common.cancel')}</Button>
                <Button variant="danger" size="sm" loading={busy === 'susp'} onClick={() => setSuspend(true)}>{t('admin.suspend')}</Button>
              </div>
            </div>
          )}

          {/* History */}
          <div>
            <div className="mb-2 flex gap-1 rounded-lg border border-white/10 bg-black/30 p-1">
              {(['tx', 'inv'] as const).map((x) => (
                <button key={x} onClick={() => setTab(x)} className={clsx('flex-1 rounded-md px-3 py-1.5 text-xs font-bold transition', tab === x ? 'bg-gold-400/15 text-gold-300' : 'text-slate-400 hover:text-white')}>
                  {x === 'tx' ? t('admin.transactions') : t('nav.inventory')}
                </button>
              ))}
            </div>
            {tab === 'tx' ? (
              <ul className="max-h-60 space-y-1 overflow-y-auto pr-1 thin-scrollbar">
                {d.transactions.map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-1.5 text-xs">
                    <span className="min-w-0 truncate"><b className="font-mono text-slate-200">{x.type}</b>{x.meta?.note ? <span className="text-slate-500"> · {x.meta.note}</span> : null}<span className="text-slate-500"> · {fmtDateTime(x.createdAt, lang)}</span></span>
                    <b className={clsx('shrink-0 font-tech', x.amount > 0 ? 'text-emerald-300' : 'text-red-300')}>{x.amount > 0 ? '+' : ''}{num(x.amount)}</b>
                  </li>
                ))}
                {d.transactions.length === 0 && <p className="py-6 text-center text-xs text-slate-500">—</p>}
              </ul>
            ) : (
              <ul className="max-h-60 space-y-1 overflow-y-auto pr-1 thin-scrollbar">
                {d.inventory.map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-1.5 text-xs">
                    <span className="flex min-w-0 items-center gap-2"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: RARITY_HEX[x.rarity as keyof typeof RARITY_HEX] }} /><span className="truncate text-slate-200">{x.name}</span>{x.locked && <span className="chip px-1.5 py-0 text-[9px] text-sky-300">{t('market.locked')}</span>}{x.listed && <span className="chip px-1.5 py-0 text-[9px] text-gold-300">{t('inventory.listed')}</span>}</span>
                    <b className="shrink-0 font-tech text-slate-300">{num(x.baseValue)} CR</b>
                  </li>
                ))}
                {d.inventory.length === 0 && <p className="py-6 text-center text-xs text-slate-500">—</p>}
              </ul>
            )}
          </div>
        </div>
      )}
      <span className="hidden"><Users size={1} /></span>
    </Modal>
  );
}
