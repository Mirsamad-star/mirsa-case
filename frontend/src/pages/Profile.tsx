import { UploadButton } from '../components/UploadButton';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeftRight, Award, BadgeCheck, Box, Boxes, CalendarCheck, Check, Coins, Flame, Gem, Library, Lock, MessageCircle, MessageSquare,
  Package, PackageOpen, Pencil, Repeat, ShieldAlert, ShieldCheck, ShoppingCart, Star, Store, UserMinus, UserPlus, Users, Vault, X,
} from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { get, patch, post, del, qs } from '../lib/api';
import { useErr } from '../lib/useError';
import { fmtDate, num } from '../lib/format';
import { AVATARS, AVATAR_BGS, AVATAR_BG_STYLE, AVATAR_GLYPH, RARITIES, RARITY_HEX } from '../lib/constants';
import { authApi } from '../lib/authApi';
import { onEvent } from '../lib/realtime';
import type { Item, Listing, PublicUser, Rarity } from '../types';
import { Avatar, Button, ConfirmDialog, EmptyState, ErrorBox, Field, Modal, PageHeader, RarityBadge, SectionTitle, Skeleton } from '../components/ui';
import { ItemCard } from '../components/ItemCard';
import { ItemArt } from '../components/ItemIcon';

interface ProfileData {
  user: PublicUser;
  stats: { items: number; collectionValue: number; casesOpened: number; tradesCompleted: number; friends: number; achievements: number; listings: number; rank: number | null; mutualFriends: number | null };
  rarityCounts: Record<Rarity, number>;
  showcase: Item[];
  activeListings: { id: number; price: number; createdAt: number; item: Item }[];
  relation: { self: boolean; friend?: boolean; incomingRequestId?: number | null; outgoingRequestId?: number | null; blocked?: boolean; blockedBy?: boolean } | null;
}
interface Ach { id: number; code: string; icon: string; xpReward: number; unlocked: boolean; unlockedAt: number | null }

const ACH_ICONS: Record<string, any> = {
  box: Box, boxes: Boxes, 'package-open': PackageOpen, gem: Gem, library: Library, vault: Vault, coins: Coins,
  'shopping-cart': ShoppingCart, repeat: Repeat, users: Users, 'message-circle': MessageCircle, flame: Flame, crown: ShieldCheck,
  'calendar-check': CalendarCheck, star: Star, store: Store,
};

function xpPct(level: number, xp: number) {
  const cur = Math.pow(level - 1, 2) * 100;
  const next = Math.pow(level, 2) * 100;
  return Math.min(100, Math.max(0, ((xp - cur) / (next - cur)) * 100));
}

export function ProfilePage() {
  const { id } = useParams();
  const userId = Number(id);
  const { t, lang } = useT();
  const errText = useErr();
  const me = useApp((s) => s.user)!;
  const onlineMap = useApp((s) => s.online);
  const toast = useApp((s) => s.toast);
  const refreshMe = useApp((s) => s.refreshUser);
  const navigate = useNavigate();
  const [data, setData] = useState<ProfileData | null>(null);
  const [ach, setAch] = useState<Ach[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [editForm, setEditForm] = useState({ avatar: me.avatar, avatarBg: me.avatarBg, bio: me.bio });
  const [reportForm, setReportForm] = useState({ reason: 'spam', details: '' });

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await get<ProfileData>(`/api/users/${userId}`);
      setData(res);
      const a = await get<{ items: Ach[] }>(`/api/achievements${qs({ userId })}`);
      setAch(a.items);
    } catch (e: any) { if (!silent) setError(e?.code || 'SERVER_ERROR'); } finally { if (!silent) setLoading(false); }
  }, [userId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => onEvent((e) => { if (['friends:update', 'trade:update', 'market:sold', 'market:removed'].includes(e.type)) load(true); }), [load]);

  if (loading) return <div className="space-y-4"><Skeleton className="h-48" /><div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-64" /><Skeleton className="h-64 lg:col-span-2" /></div></div>;
  if (error || !data) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <ErrorBox text={error ? (t(`errors.${error}` as any) === `errors.${error}` ? t('profile.notFound') : t(`errors.${error}` as any)) : t('profile.notFound')} onRetry={() => load()} />
        <div className="text-center"><Link to="/leaderboard"><Button variant="outline">{t('nav.leaderboard')}</Button></Link></div>
      </div>
    );
  }

  const u = data.user;
  const rel = (data.relation || {}) as NonNullable<ProfileData['relation']>;
  const online = onlineMap[u.id] !== undefined ? onlineMap[u.id] : u.online;
  const isSelf = rel.self || u.id === me.id;

  async function addFriend() {
    setBusy('friend');
    try { await post('/api/friends/request', { userId: u.id }); toast(t('chat.requestSent'), 'success'); load(true); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function acceptFriend() {
    if (!rel.incomingRequestId) return;
    setBusy('accept');
    try { await post(`/api/friends/requests/${rel.incomingRequestId}/accept`); toast(t('chat.friends'), 'success'); load(true); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function removeFriend() {
    setBusy('remove');
    try { await del(`/api/friends/${u.id}`); toast(t('chat.removeFriend'), 'success'); setConfirmRemove(false); load(true); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function blockUser() {
    setBusy('block');
    try { await post(`/api/users/${u.id}/block`); toast(t('chat.block'), 'success'); setConfirmBlock(false); load(true); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function unblockUser() {
    setBusy('unblock');
    try { await del(`/api/users/${u.id}/block`); toast(t('chat.unblock'), 'success'); load(true); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function startTrade() {
    setBusy('trade');
    try {
      const res = await post<{ trade: { id: number } }>('/api/trades', { receiverId: u.id });
      navigate(`/trades/${res.trade.id}`);
    } catch (e: any) {
      if (e?.code === 'TRADE_ALREADY_EXISTS' && e?.data?.tradeId) navigate(`/trades/${e.data.tradeId}`);
      else toast(errText(e), 'error');
    } finally { setBusy(''); }
  }
  async function saveProfile() {
    setBusy('save');
    try {
      const res = await authApi.updateProfile({ avatar: editForm.avatar, avatarBg: editForm.avatarBg, bio: editForm.bio });
      useApp.getState().setUser(res.user);
      toast(t('profile.saved'), 'success');
      setEditOpen(false);
      load(true);
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function submitReport() {
    setBusy('report');
    try {
      await post('/api/reports', { targetUserId: u.id, reason: reportForm.reason, details: reportForm.details });
      toast(t('profile.reportSent'), 'success');
      setReportOpen(false); setReportForm({ reason: 'spam', details: '' });
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }

  const statCards = [
    { label: t('profile.items'), value: num(data.stats.items), icon: Package },
    { label: t('profile.collectionValue'), value: num(data.stats.collectionValue), icon: Coins },
    { label: t('profile.casesOpened'), value: num(data.stats.casesOpened), icon: Boxes },
    { label: t('profile.trades'), value: num(data.stats.tradesCompleted), icon: Repeat },
    { label: t('profile.friends'), value: num(data.stats.friends), icon: Users },
    { label: t('profile.achievements'), value: `${ach.filter((a) => a.unlocked).length}/${ach.length}`, icon: Award },
  ];
  const maxRarity = Math.max(1, ...RARITIES.map((r) => data.rarityCounts[r] || 0));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="panel relative overflow-hidden p-5 sm:p-7">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32" style={{ background: `linear-gradient(180deg, ${RARITY_HEX.special}14, transparent)` }} />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start">
          <div className="relative">
            <Avatar username={u.username} avatar={u.avatar} avatarBg={u.avatarBg} size={96} online={online} className="ring-4 ring-gold-400/25" />
            {u.id === me.id && <UploadButton kind="avatar" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-black text-white sm:text-3xl">{u.username}</h1>
              {u.role === 'admin' && <span className="chip border-gold-400/40 bg-gold-400/12 text-gold-300"><ShieldCheck size={12} />{t('profile.adminBadge')}</span>}
              {u.emailVerified && <span className="chip border-sky-400/30 text-sky-300"><BadgeCheck size={12} />{t('profile.verified')}</span>}
              <span className={clsx('chip', online ? 'border-emerald-400/30 text-emerald-300' : 'text-slate-400')}>{online ? t('chat.online') : t('chat.offline')}</span>
            </div>
            <p className="mt-2 max-w-2xl text-sm text-slate-300">{u.bio || <span className="text-slate-500">—</span>}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400">
              <span>{t('profile.memberSince')}: <b className="text-slate-200">{fmtDate(u.createdAt, lang)}</b></span>
              {data.stats.rank && <span>{t('leaderboard.rank')}: <b className="text-gold-300">#{data.stats.rank}</b></span>}
              {data.stats.mutualFriends ? <span>{t('profile.mutualFriends', { n: data.stats.mutualFriends })}</span> : null}
              <span>{t('common.level')} <b className="text-gold-300">{u.level}</b> · {num(u.xp)} XP</span>
            </div>
            <div className="mt-2 h-1.5 max-w-sm overflow-hidden rounded-full bg-white/[0.07]">
              <div className="h-full rounded-full bg-gradient-to-r from-gold-500 to-gold-300" style={{ width: `${xpPct(u.level, u.xp)}%` }} />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 sm:flex-col sm:items-stretch">
            {isSelf ? (
              <Button variant="gold" size="sm" onClick={() => { setEditForm({ avatar: me.avatar, avatarBg: me.avatarBg, bio: me.bio }); setEditOpen(true); }} icon={<Pencil size={15} />}>{t('profile.edit')}</Button>
            ) : rel.blockedBy ? (
              <span className="chip text-red-300"><Lock size={12} />{t('errors.USER_BLOCKED')}</span>
            ) : (
              <>
                {rel.friend && <Link to={`/chat?with=${u.id}`}><Button variant="gold" size="sm" className="w-full" icon={<MessageCircle size={15} />}>{t('profile.actionMessage')}</Button></Link>}
                {!rel.friend && rel.incomingRequestId && <Button variant="gold" size="sm" loading={busy === 'accept'} onClick={acceptFriend} icon={<Check size={15} />}>{t('profile.actionAccept')}</Button>}
                {!rel.friend && !rel.incomingRequestId && !rel.outgoingRequestId && <Button variant="gold" size="sm" loading={busy === 'friend'} onClick={addFriend} icon={<UserPlus size={15} />}>{t('chat.addFriend')}</Button>}
                {!rel.friend && rel.outgoingRequestId && <span className="chip justify-center border-gold-400/30 text-gold-300">{t('profile.actionRequested')}</span>}
                {!rel.blocked && <Button variant="outline" size="sm" loading={busy === 'trade'} onClick={startTrade} icon={<ArrowLeftRight size={15} />}>{t('profile.actionTrade')}</Button>}
                {rel.blocked ? <Button variant="outline" size="sm" loading={busy === 'unblock'} onClick={unblockUser} icon={<Lock size={15} />}>{t('profile.actionUnblock')}</Button>
                  : <Button variant="danger" size="sm" onClick={() => setConfirmBlock(true)} icon={<ShieldAlert size={15} />}>{t('profile.actionBlock')}</Button>}
                <div className="flex gap-2">
                  {rel.friend && <Button variant="ghost" size="sm" onClick={() => setConfirmRemove(true)} icon={<UserMinus size={15} />}>{t('profile.actionRemoveFriend')}</Button>}
                  <Button variant="ghost" size="sm" onClick={() => setReportOpen(true)}><MessageSquare size={15} />{t('profile.actionReport')}</Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {statCards.map((s) => (
          <div key={s.label} className="panel flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-400/10 text-gold-300 ring-1 ring-gold-400/20"><s.icon size={18} /></span>
            <div className="min-w-0"><div className="font-tech text-xl font-black leading-none text-white">{s.value}</div><div className="mt-1 truncate text-[11px] text-slate-400">{s.label}</div></div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.6fr]">
        {/* Rarity breakdown */}
        <div className="panel p-5">
          <SectionTitle title={t('profile.rarityBreakdown')} />
          <div className="space-y-2.5">
            {RARITIES.map((r) => (
              <div key={r}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold" style={{ color: RARITY_HEX[r] }}>{t(`rarity.${r}` as any)}</span>
                  <span className="font-tech font-bold text-slate-300">{data.rarityCounts[r] || 0}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full transition-all" style={{ width: `${((data.rarityCounts[r] || 0) / maxRarity) * 100}%`, background: RARITY_HEX[r] }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Showcase */}
        <div className="panel p-5">
          <SectionTitle title={t('profile.showcase')} subtitle={t('profile.collectionValue') + ': ' + num(data.stats.collectionValue) + ' CR'} />
          {data.showcase.length === 0 ? <EmptyState icon={<Gem size={24} />} title={t('profile.noItems')} /> : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {data.showcase.map((it) => <ItemCard key={`${it.id}-${it.name}`} item={it} compact />)}
            </div>
          )}
        </div>
      </div>

      {/* Achievements */}
      <div className="panel p-5">
        <SectionTitle title={t('profile.achievements')} subtitle={`${ach.filter((a) => a.unlocked).length} / ${ach.length}`} />
        {ach.length === 0 ? <EmptyState icon={<Award size={24} />} title={t('profile.noAchievements')} /> : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {ach.map((a) => {
              const Icon = ACH_ICONS[a.icon] || Award;
              return (
                <div key={a.code} className={clsx('flex items-start gap-3 rounded-xl border px-3.5 py-3 transition', a.unlocked ? 'border-gold-400/30 bg-gold-400/[0.06]' : 'border-white/[0.05] bg-white/[0.015] opacity-60')}>
                  <span className={clsx('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', a.unlocked ? 'bg-gold-400/15 text-gold-300' : 'bg-white/[0.05] text-slate-500')}><Icon size={19} /></span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">{t(`ach.${a.code}.name` as any)}</div>
                    <div className="text-[11px] leading-snug text-slate-400">{t(`ach.${a.code}.desc` as any)}</div>
                    <div className="mt-1 text-[10px] font-bold uppercase tracking-wide text-gold-300/80">{t('ach.xpReward', { xp: a.xpReward })}{a.unlocked ? ` · ${t('ach.unlocked')}` : ` · ${t('ach.locked')}`}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Listings */}
      {data.activeListings.length > 0 && (
        <div className="panel p-5">
          <SectionTitle title={t('profile.listings')} action={<Link to="/market" className="text-xs font-semibold text-gold-300 hover:underline">{t('nav.market')}</Link>} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
            {data.activeListings.map((l) => (
              <div key={l.id} className="rounded-2xl border border-white/[0.07] p-3" style={{ background: `linear-gradient(180deg, ${RARITY_HEX[l.item.rarity]}14, rgba(8,10,14,0.92))` }}>
                <ItemArt item={l.item} className="h-16 w-full" />
                <div className="mt-1.5 truncate text-xs font-bold" style={{ color: l.item.color }}>{l.item.name}</div>
                <div className="mt-1 flex items-center justify-between"><RarityBadge rarity={l.item.rarity} /><span className="font-tech text-xs font-bold text-gold-200">{num(l.price)} CR</span></div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Edit modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={t('profile.edit')} size="md"
        footer={<><Button variant="ghost" onClick={() => setEditOpen(false)}>{t('common.cancel')}</Button><Button variant="gold" loading={busy === 'save'} onClick={saveProfile}>{t('common.save')}</Button></>}>
        <div className="space-y-5">
          <div>
            <span className="label">{t('profile.avatar')}</span>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {AVATARS.map((a) => (
                <button key={a} onClick={() => setEditForm({ ...editForm, avatar: a })}
                  className={clsx('flex h-12 items-center justify-center rounded-xl text-2xl ring-1 transition', editForm.avatar === a ? 'bg-gold-400/15 ring-gold-400' : 'bg-white/[0.03] ring-white/10 hover:ring-white/30')}>
                  {AVATAR_GLYPH[a]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="label">{t('profile.avatarBg')}</span>
            <div className="flex flex-wrap gap-2">
              {AVATAR_BGS.map((bg) => (
                <button key={bg} onClick={() => setEditForm({ ...editForm, avatarBg: bg })}
                  className={clsx('flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition', editForm.avatarBg === bg ? 'border-gold-400 text-gold-200' : 'border-white/10 text-slate-300 hover:border-white/25')}>
                  <span className="h-5 w-5 rounded-full" style={{ background: AVATAR_BG_STYLE[bg] }} />{t(`settings.bg.${bg}` as any)}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
            <Avatar username={me.username} avatar={editForm.avatar} avatarBg={editForm.avatarBg} size={48} online />
            <div><div className="text-sm font-bold text-white">{me.username}</div><div className="text-xs text-slate-400">{editForm.bio || '—'}</div></div>
          </div>
          <Field label={t('profile.bio')}>
            <textarea className="input" maxLength={200} placeholder={t('settings.bioPlaceholder')} value={editForm.bio} onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })} />
          </Field>
        </div>
      </Modal>

      {/* Report modal */}
      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title={t('profile.reportTitle', { name: u.username })} size="sm"
        footer={<><Button variant="ghost" onClick={() => setReportOpen(false)}>{t('common.cancel')}</Button><Button variant="danger" loading={busy === 'report'} onClick={submitReport}>{t('profile.reportSubmit')}</Button></>}>
        <div className="space-y-4">
          <Field label={t('profile.reportReason')}>
            <select className="input" value={reportForm.reason} onChange={(e) => setReportForm({ ...reportForm, reason: e.target.value })}>
              {['spam', 'harassment', 'scam', 'offensive', 'cheating', 'other'].map((r) => <option key={r} value={r}>{t(`profile.reason.${r}` as any)}</option>)}
            </select>
          </Field>
          <Field label={t('profile.reportDetails')}>
            <textarea className="input" maxLength={600} placeholder={t('profile.reportDetailsPlaceholder')} value={reportForm.details} onChange={(e) => setReportForm({ ...reportForm, details: e.target.value })} />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog open={confirmBlock} title={t('profile.actionBlock')} text={t('profile.blockConfirm', { name: u.username })} danger loading={busy === 'block'} onConfirm={blockUser} onCancel={() => setConfirmBlock(false)} />
      <ConfirmDialog open={confirmRemove} title={t('profile.actionRemoveFriend')} text={t('profile.removeFriendConfirm', { name: u.username })} danger loading={busy === 'remove'} onConfirm={removeFriend} onCancel={() => setConfirmRemove(false)} />
      {busy === 'x' && <span onClick={refreshMe} />}
    </div>
  );
}

void PageHeader; void patch; void X;
