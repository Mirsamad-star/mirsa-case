import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, MessageCircle, Search, Send, ShieldAlert, UserMinus, UserPlus, Users, X } from 'lucide-react';
import clsx from 'clsx';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { del, get, post } from '../lib/api';
import { useErr } from '../lib/useError';
import { fmtClock, timeAgo } from '../lib/format';
import { onEvent } from '../lib/realtime';
import { sfx } from '../lib/sound';
import type { PublicUser } from '../types';
import { Avatar, Button, EmptyState, ErrorBox, PageHeader, Skeleton, Tabs } from '../components/ui';

interface Conversation { user: PublicUser; lastMessage: { id: number; senderId: number; receiverId: number; body: string; deleted: boolean; createdAt: number } | null; unread: number }
interface Message { id: number; senderId: number; receiverId: number; body: string; deleted: boolean; createdAt: number; readAt: number | null }
interface FriendsData { friends: PublicUser[]; incoming: { requestId: number; createdAt: number; user: PublicUser }[]; outgoing: { requestId: number; createdAt: number; user: PublicUser }[]; blocked: PublicUser[] }
interface SearchUser extends PublicUser { relation?: any }

export function ChatPage() {
  const { t, lang } = useT();
  const errText = useErr();
  const user = useApp((s) => s.user)!;
  const onlineMap = useApp((s) => s.online);
  const toast = useApp((s) => s.toast);
  const [params, setParams] = useSearchParams();
  const withId = params.get('with') ? Number(params.get('with')) : null;
  const [tab, setTab] = useState<'conversations' | 'friends'>(withId ? 'conversations' : 'conversations');
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [friends, setFriends] = useState<FriendsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadConvs = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try { setConvs((await get<{ items: Conversation[] }>('/api/chat/conversations')).items); setError(''); }
    catch (e) { if (!silent) setError(errText(e)); } finally { if (!silent) setLoading(false); }
  }, [errText]);
  const loadFriends = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try { setFriends(await get<FriendsData>('/api/friends')); setError(''); }
    catch (e) { if (!silent) setError(errText(e)); } finally { if (!silent) setLoading(false); }
  }, [errText]);

  useEffect(() => { loadConvs(); loadFriends(); }, [loadConvs, loadFriends]);
  useEffect(() => {
    if (withId) { setConvs((c) => c.map((x) => (x.user.id === withId ? { ...x, unread: 0 } : x))); }
  }, [withId]);
  useEffect(() => onEvent((e) => {
    if (e.type === 'chat:message') { loadConvs(true); }
    if (e.type === 'friends:update' || e.type === 'presence') { loadFriends(true); loadConvs(true); }
  }), [loadConvs, loadFriends]);

  const isOnline = (u: PublicUser) => (onlineMap[u.id] !== undefined ? onlineMap[u.id] : u.online);
  const activeConv = withId ? convs.find((c) => c.user.id === withId) : null;

  return (
    <div>
      <PageHeader title={t('chat.title')} subtitle={t('chat.subtitle')} icon={<MessageCircle size={20} />} />

      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        {/* Left: list */}
        <div className={clsx('panel flex flex-col overflow-hidden', withId && 'hidden lg:flex')}>
          <div className="border-b border-white/[0.06] p-3">
            <Tabs value={tab} onChange={setTab} className="w-full" tabs={[
              { value: 'conversations', label: t('chat.conversations'), count: convs.reduce((s, c) => s + c.unread, 0) || undefined },
              { value: 'friends', label: t('chat.findFriends'), count: friends?.incoming.length || undefined },
            ]} />
          </div>
          <div className="max-h-[560px] overflow-y-auto p-2 thin-scrollbar">
            {tab === 'conversations' && (
              <>
                {loading && <div className="space-y-2 p-1">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>}
                {!loading && convs.length === 0 && (
                  <div className="px-2 py-8 text-center">
                    <p className="text-sm font-semibold text-slate-300">{t('chat.noConversations')}</p>
                    <p className="mt-1 text-xs text-slate-500">{t('chat.noConversationsHint')}</p>
                    <Button size="sm" variant="outline" className="mt-3" onClick={() => setTab('friends')}>{t('chat.addFriend')}</Button>
                  </div>
                )}
                {convs.map((c) => (
                  <button key={c.user.id} onClick={() => setParams({ with: String(c.user.id) })}
                    className={clsx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition', withId === c.user.id ? 'bg-gold-400/12 ring-1 ring-gold-400/30' : 'hover:bg-white/[0.04]')}>
                    <Avatar username={c.user.username} avatar={c.user.avatar} avatarBg={c.user.avatarBg} size={40} online={isOnline(c.user)} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold text-white">{c.user.username}</span>
                        {c.lastMessage && <span className="shrink-0 text-[10px] text-slate-500">{timeAgo(c.lastMessage.createdAt, lang)}</span>}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className={clsx('truncate text-xs', c.unread > 0 ? 'font-semibold text-slate-200' : 'text-slate-500')}>
                          {c.lastMessage ? `${c.lastMessage.senderId === user.id ? `${t('chat.you')}: ` : ''}${c.lastMessage.deleted ? '…' : c.lastMessage.body}` : t('chat.noMessages')}
                        </span>
                        {c.unread > 0 && <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-gold-400 px-1.5 text-[10px] font-black text-ink-950">{c.unread}</span>}
                      </div>
                    </div>
                  </button>
                ))}
              </>
            )}
            {tab === 'friends' && (
              <FriendsPanel data={friends} loading={loading} lang={lang} isOnline={isOnline} onChanged={() => { loadFriends(true); loadConvs(true); }} onMessage={(id) => { setTab('conversations'); setParams({ with: String(id) }); }} />
            )}
          </div>
        </div>

        {/* Right: chat */}
        <div className={clsx('panel flex min-h-[560px] flex-col overflow-hidden', !withId && 'hidden lg:flex')}>
          {withId ? (
            <ChatWindow friendId={withId} onBack={() => setParams({})} friend={(activeConv?.user) || friends?.friends.find((f) => f.id === withId) || null} />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gold-400/10 text-gold-300 ring-1 ring-gold-400/25"><MessageCircle size={28} /></div>
              <h3 className="font-display text-lg font-bold text-white">{t('chat.conversations')}</h3>
              <p className="mt-1 max-w-xs text-sm text-slate-400">{t('chat.noConversationsHint')}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FriendsPanel({ data, loading, lang, isOnline, onChanged, onMessage }: {
  data: FriendsData | null; loading: boolean; lang: any; isOnline: (u: PublicUser) => boolean; onChanged: () => void; onMessage: (id: number) => void;
}) {
  const { t } = useT();
  const errText = useErr();
  const toast = useApp((s) => s.toast);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<SearchUser[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    const term = q.trim();
    if (!term) { setResults(null); return; }
    setSearching(true);
    const id = window.setTimeout(() => {
      get<{ items: SearchUser[] }>(`/api/users/search?q=${encodeURIComponent(term)}`).then((r) => setResults(r.items)).catch(() => setResults([])).finally(() => setSearching(false));
    }, 250);
    return () => window.clearTimeout(id);
  }, [q]);

  async function requestFriend(userId: number) {
    setBusy(`req-${userId}`);
    try {
      const res = await post<{ accepted?: boolean }>('/api/friends/request', { userId });
      toast(res.accepted ? t('notif.friend_accepted', { actor: '' }) : t('chat.requestSent'), 'success');
      sfx.coin();
      onChanged();
      // refresh search results so the button state updates
      setQ((v) => v + ' ');
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function accept(id: number) {
    setBusy(`acc-${id}`);
    try { await post(`/api/friends/requests/${id}/accept`); toast(t('trades.status.open'), 'success'); onChanged(); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function decline(id: number) {
    setBusy(`dec-${id}`);
    try { await post(`/api/friends/requests/${id}/decline`); onChanged(); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function removeFriend(id: number) {
    setBusy(`rm-${id}`);
    try { await del(`/api/friends/${id}`); onChanged(); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function unblock(id: number) {
    setBusy(`ub-${id}`);
    try { await del(`/api/users/${id}/block`); toast(t('chat.unblock'), 'success'); onChanged(); }
    catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }

  if (loading && !data) return <div className="space-y-2 p-1">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>;

  return (
    <div className="space-y-5 p-1">
      <div>
        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">{t('chat.searchUsers')}</p>
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input className="input pl-9 py-2 text-sm" placeholder={t('chat.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {searching && <p className="mt-2 px-1 text-xs text-slate-500">{t('common.loading')}</p>}
        {results && results.length === 0 && !searching && <p className="mt-2 px-1 text-xs text-slate-500">{t('trades.noUsers')}</p>}
        {results && results.map((u) => {
          const rel = u.relation || {};
          const isFriend = !!rel.friend;
          const outgoing = !!rel.outgoingRequestId;
          const incoming = !!rel.incomingRequestId;
          return (
            <div key={u.id} className="mt-1.5 flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
              <Link to={`/profile/${u.id}`} className="flex min-w-0 flex-1 items-center gap-2.5">
                <Avatar username={u.username} avatar={u.avatar} avatarBg={u.avatarBg} size={32} online={isOnline(u)} />
                <div className="min-w-0"><div className="truncate text-sm font-bold text-white">{u.username}</div><div className="text-[10px] text-slate-500">{t('common.level')} {u.level}</div></div>
              </Link>
              {isFriend ? <Button size="xs" variant="outline" onClick={() => onMessage(u.id)} icon={<MessageCircle size={13} />}>{t('chat.message')}</Button>
                : incoming ? <Button size="xs" variant="gold" loading={busy === `req-${u.id}`} onClick={() => requestFriend(u.id)}>{t('profile.actionAccept')}</Button>
                  : outgoing ? <span className="chip px-2 py-1 text-[10px] text-slate-400">{t('chat.requestSent')}</span>
                    : <Button size="xs" variant="gold" loading={busy === `req-${u.id}`} onClick={() => requestFriend(u.id)} icon={<UserPlus size={13} />}>{t('chat.addFriend')}</Button>}
            </div>
          );
        })}
        {!results && <p className="mt-2 px-1 text-[11px] text-slate-500">{t('chat.noFriendsHint')}</p>}
      </div>

      {data && data.incoming.length > 0 && (
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-gold-300">{t('chat.incoming')}</p>
          {data.incoming.map((r) => (
            <div key={r.requestId} className="mb-1.5 flex items-center gap-2.5 rounded-xl border border-gold-400/25 bg-gold-400/[0.06] px-3 py-2">
              <Link to={`/profile/${r.user.id}`} className="flex min-w-0 flex-1 items-center gap-2.5">
                <Avatar username={r.user.username} avatar={r.user.avatar} avatarBg={r.user.avatarBg} size={32} online={isOnline(r.user)} />
                <span className="truncate text-sm font-bold text-white">{r.user.username}</span>
              </Link>
              <Button size="xs" variant="gold" loading={busy === `acc-${r.requestId}`} onClick={() => accept(r.requestId)} icon={<Check size={13} />}>{t('trades.accept')}</Button>
              <Button size="xs" variant="danger" loading={busy === `dec-${r.requestId}`} onClick={() => decline(r.requestId)} icon={<X size={13} />} />
            </div>
          ))}
        </div>
      )}

      {data && data.outgoing.length > 0 && (
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">{t('chat.outgoing')}</p>
          {data.outgoing.map((r) => (
            <div key={r.requestId} className="mb-1.5 flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
              <Avatar username={r.user.username} avatar={r.user.avatar} avatarBg={r.user.avatarBg} size={30} />
              <span className="flex-1 truncate text-sm text-slate-200">{r.user.username}</span>
              <span className="text-[10px] text-slate-500">{timeAgo(r.createdAt, lang)}</span>
            </div>
          ))}
        </div>
      )}

      <div>
        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">{t('chat.friends')} {data ? `(${data.friends.length})` : ''}</p>
        {data && data.friends.length === 0 && <p className="px-1 text-xs text-slate-500">{t('chat.noFriends')}</p>}
        {data?.friends.map((f) => (
          <div key={f.id} className="mb-1.5 flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
            <Link to={`/profile/${f.id}`} className="flex min-w-0 flex-1 items-center gap-2.5">
              <Avatar username={f.username} avatar={f.avatar} avatarBg={f.avatarBg} size={32} online={isOnline(f)} />
              <div className="min-w-0"><div className="truncate text-sm font-bold text-white">{f.username}</div><div className={clsx('text-[10px]', isOnline(f) ? 'text-emerald-400' : 'text-slate-500')}>{isOnline(f) ? t('chat.online') : t('chat.offline')}</div></div>
            </Link>
            <Button size="xs" variant="gold" onClick={() => onMessage(f.id)} icon={<MessageCircle size={13} />}>{t('chat.message')}</Button>
            <Button size="xs" variant="ghost" loading={busy === `rm-${f.id}`} onClick={() => removeFriend(f.id)} title={t('chat.removeFriend')} icon={<UserMinus size={13} />} />
          </div>
        ))}
      </div>

      {data && data.blocked.length > 0 && (
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-red-300"><ShieldAlert size={12} />{t('chat.blocked')}</p>
          {data.blocked.map((b) => (
            <div key={b.id} className="mb-1.5 flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
              <Avatar username={b.username} avatar={b.avatar} avatarBg={b.avatarBg} size={28} />
              <span className="flex-1 truncate text-sm text-slate-200">{b.username}</span>
              <Button size="xs" variant="outline" loading={busy === `ub-${b.id}`} onClick={() => unblock(b.id)}>{t('chat.unblock')}</Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ChatWindow({ friendId, friend, onBack }: { friendId: number; friend: PublicUser | null; onBack: () => void }) {
  const { t, lang } = useT();
  const errText = useErr();
  const user = useApp((s) => s.user)!;
  const onlineMap = useApp((s) => s.online);
  const toast = useApp((s) => s.toast);
  const [messages, setMessages] = useState<Message[]>([]);
  const [info, setInfo] = useState<PublicUser | null>(friend);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<number | null>(null);
  const lastTypingSent = useRef(0);

  const scrollToBottom = (smooth = true) => {
    window.requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'end' }));
  };

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await get<{ friend: PublicUser; items: Message[]; hasMore: boolean }>(`/api/chat/${friendId}/messages`);
      setMessages(res.items); setInfo(res.friend); setHasMore(res.hasMore);
      setTimeout(() => scrollToBottom(false), 50);
    } catch (e) { setError(errText(e)); } finally { setLoading(false); }
  }, [friendId, errText]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => onEvent((e) => {
    if (e.type === 'chat:message' && e.message && (e.message.senderId === friendId || e.message.receiverId === friendId)) {
      const msg: Message = e.message;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      setTyping(false);
      scrollToBottom();
      if (msg.senderId === friendId) { get(`/api/chat/${friendId}/messages?limit=10`).catch(() => {}); }
    }
    if (e.type === 'chat:typing' && e.from === friendId) {
      setTyping(true);
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
      typingTimer.current = window.setTimeout(() => setTyping(false), 2600);
    }
  }), [friendId]);

  async function loadOlder() {
    if (loadingOlder || messages.length === 0) return;
    setLoadingOlder(true);
    try {
      const res = await get<{ items: Message[]; hasMore: boolean }>(`/api/chat/${friendId}/messages?before=${messages[0].id}`);
      setMessages((prev) => [...res.items, ...prev]); setHasMore(res.hasMore);
    } catch (e) { toast(errText(e), 'error'); } finally { setLoadingOlder(false); }
  }

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const res = await post<{ message: Message }>(`/api/chat/${friendId}/messages`, { body });
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setText('');
      scrollToBottom();
    } catch (e) { toast(errText(e), 'error'); sfx.error(); } finally { setSending(false); }
  }

  function onTextChange(v: string) {
    setText(v);
    const now = Date.now();
    if (v.trim() && now - lastTypingSent.current > 1800) {
      lastTypingSent.current = now;
      post(`/api/chat/${friendId}/typing`).catch(() => {});
    }
  }

  const u = info || friend;
  const online = u ? (onlineMap[u.id] !== undefined ? onlineMap[u.id] : u.online) : false;

  if (error) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3">
          <button onClick={onBack} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 lg:hidden"><ArrowLeft size={17} /></button>
          <span className="text-sm font-semibold text-slate-300">{t('chat.title')}</span>
        </div>
        <div className="flex flex-1 items-center justify-center p-6"><EmptyState icon={<MessageCircle size={24} />} title={error} /></div>
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3">
        <button onClick={onBack} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 lg:hidden" aria-label="back"><ArrowLeft size={17} /></button>
        {u && <Avatar username={u.username} avatar={u.avatar} avatarBg={u.avatarBg} size={38} online={online} />}
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-sm font-bold text-white">{u?.username || '…'}</div>
          <div className="text-[11px] text-slate-400">
            {typing ? <span className="text-gold-300">{t('chat.typing')}</span> : online ? <span className="text-emerald-400">{t('chat.online')}</span> : (u?.lastSeen ? t('chat.lastSeen', { time: timeAgo(u.lastSeen, lang) }) : t('chat.offline'))}
          </div>
        </div>
        {u && <Link to={`/profile/${u.id}`} className="text-xs font-semibold text-gold-300 hover:underline">{t('profile.title')}</Link>}
      </div>

      <div ref={boxRef} className="flex-1 space-y-2 overflow-y-auto px-4 py-4 thin-scrollbar" style={{ maxHeight: '460px' }}>
        {hasMore && <div className="text-center"><Button size="xs" variant="ghost" loading={loadingOlder} onClick={loadOlder}>{t('chat.loadOlder')}</Button></div>}
        {loading && <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className={clsx('h-10', i % 2 ? 'ml-auto w-2/3' : 'w-1/2')} />)}</div>}
        {!loading && messages.length === 0 && <p className="py-10 text-center text-sm text-slate-500">{t('chat.noMessages')}</p>}
        {messages.map((m) => {
          const mine = m.senderId === user.id;
          return (
            <div key={m.id} className={clsx('flex', mine ? 'justify-end' : 'justify-start')}>
              <div className={clsx('max-w-[78%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm', mine ? 'rounded-br-md bg-gradient-to-br from-gold-500/90 to-gold-600/90 text-ink-950' : 'rounded-bl-md border border-white/[0.07] bg-white/[0.05] text-slate-100')}>
                <div className="whitespace-pre-wrap break-words">{m.body}</div>
                <div className={clsx('mt-1 text-right text-[9px] font-semibold', mine ? 'text-ink-950/60' : 'text-slate-500')}>{fmtClock(m.createdAt, lang)}</div>
              </div>
            </div>
          );
        })}
        {typing && (
          <div className="flex justify-start"><div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-white/[0.07] bg-white/[0.05] px-3.5 py-2.5">
            {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold-300" style={{ animationDelay: `${i * 0.12}s` }} />)}
          </div></div>
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-white/[0.06] p-3">
        <div className="flex items-end gap-2">
          <textarea
            className="input max-h-32 min-h-[44px] flex-1 resize-none py-2.5"
            rows={1}
            placeholder={t('chat.messagePlaceholder')}
            value={text}
            maxLength={500}
            onChange={(e) => onTextChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
          />
          <Button variant="gold" loading={sending} disabled={!text.trim()} onClick={send} icon={<Send size={16} />} className="h-11 shrink-0">{t('chat.send')}</Button>
        </div>
        <p className="mt-2 px-1 text-[10px] text-slate-500">{t('chat.moderationNote')}</p>
      </div>
    </>
  );
}

void Users; void useMemo;
