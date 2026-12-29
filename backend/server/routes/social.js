import { Router } from 'express';
import { z } from 'zod';
import { get, all, run, tx } from '../db.js';
import { requireAuth, optionalAuth } from '../auth.js';
import {
  err, now, asyncRoute, notify, addXp, unlockAchievement, publicUser, areFriends,
  isBlockedBetween, parsePagination, likePattern, itemAssets,
} from '../core.js';
import { pushToUser } from '../realtime.js';
import { rateLimit } from '../ratelimit.js';
import { RARITIES } from '../constants.js';
import { expireTrades } from './trades.js';

const router = Router();

// ---------------- Leaderboard ----------------

function periodStart(period) {
  if (period === 'daily') return Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
  if (period === 'weekly') return now() - 7 * 86400000;
  if (period === 'monthly') return now() - 30 * 86400000;
  return 0;
}

function leaderboardRows(period) {
  const since = periodStart(period);
  const rows = all(
    `SELECT u.id, u.username, u.avatar, u.avatar_bg, u.level, u.xp, u.created_at,
       (SELECT COUNT(*) FROM inventory i WHERE i.user_id = u.id) AS items,
       (SELECT COALESCE(SUM(it.base_value), 0) FROM inventory i JOIN items it ON it.id = i.item_id WHERE i.user_id = u.id) AS collection_score,
       (SELECT COUNT(*) FROM case_openings o WHERE o.user_id = u.id AND o.created_at >= ?) AS cases_opened,
       (SELECT COALESCE(SUM(o.price), 0) FROM case_openings o WHERE o.user_id = u.id AND o.created_at >= ?) AS opened_value,
       (SELECT COUNT(*) FROM trades t WHERE (t.sender_id = u.id OR t.receiver_id = u.id) AND t.status = 'completed' AND t.completed_at >= ?) AS trades,
       (SELECT COALESCE(SUM(x.amount), 0) FROM transactions x WHERE x.user_id = u.id AND x.created_at >= ? AND x.amount > 0 AND x.type IN ('market_sale','bot_sale','daily','mission')) AS earned,
       (SELECT COUNT(*) FROM inventory i WHERE i.user_id = u.id AND i.created_at >= ?) AS new_items
     FROM users u WHERE u.is_suspended = 0 AND u.role = 'user'`,
    since, since, since, since, since,
  );
  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    avatar: r.avatar,
    avatarBg: r.avatar_bg,
    level: r.level,
    xp: r.xp,
    items: r.items,
    collectionScore: r.collection_score,
    casesOpened: r.cases_opened,
    trades: r.trades,
    newItems: r.new_items,
    score: Math.round(r.opened_value + r.trades * 1000 + r.earned),
  })).sort((a, b) => b.score - a.score || b.xp - a.xp || a.id - b.id);
}

router.get('/leaderboard', optionalAuth, (req, res) => {
  const period = ['daily', 'weekly', 'monthly', 'all'].includes(String(req.query.period)) ? String(req.query.period) : 'all';
  const limit = Math.min(100, Math.max(3, parseInt(req.query.limit, 10) || 50));
  const ranked = leaderboardRows(period);
  const items = ranked.slice(0, limit).map((r, i) => ({ rank: i + 1, ...r, online: undefined }));
  const mine = req.user ? ranked.findIndex((r) => r.id === req.user.id) : -1;
  res.json({
    period,
    total: ranked.length,
    items,
    me: mine >= 0 ? { rank: mine + 1, ...ranked[mine] } : null,
  });
});

// ---------------- Users / profiles ----------------

function relationTo(viewerId, targetId) {
  if (!viewerId) return null;
  if (viewerId === targetId) return { self: true };
  const friend = areFriends(viewerId, targetId);
  const incoming = get("SELECT id FROM friend_requests WHERE from_id = ? AND to_id = ? AND status = 'pending'", targetId, viewerId);
  const outgoing = get("SELECT id FROM friend_requests WHERE from_id = ? AND to_id = ? AND status = 'pending'", viewerId, targetId);
  const blocked = !!get('SELECT 1 AS x FROM blocks WHERE blocker_id = ? AND blocked_id = ?', viewerId, targetId);
  const blockedBy = !!get('SELECT 1 AS x FROM blocks WHERE blocker_id = ? AND blocked_id = ?', targetId, viewerId);
  const activeTrade = get(
    "SELECT id FROM trades WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) AND status IN ('pending','open') LIMIT 1",
    viewerId, targetId, targetId, viewerId,
  );
  return { self: false, friend, incomingRequestId: incoming?.id || null, outgoingRequestId: outgoing?.id || null, blocked, blockedBy, activeTradeId: activeTrade?.id || null };
}

router.get('/users/search', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 30);
  if (q.length < 1) return res.json({ items: [] });
  const rows = all(
    "SELECT * FROM users WHERE username LIKE ? ESCAPE '\\' COLLATE NOCASE AND id <> ? AND is_suspended = 0 AND role = 'user' ORDER BY username ASC LIMIT 12",
    likePattern(q), req.user.id,
  );
  res.json({ items: rows.map((u) => publicUser(u, { relation: relationTo(req.user.id, u.id) })) });
});

router.get('/users/:id', optionalAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) err(404, 'USER_NOT_FOUND');
  const u = get('SELECT * FROM users WHERE id = ?', id);
  if (!u) err(404, 'USER_NOT_FOUND');
  const rel = relationTo(req.user?.id, id);
  const stats = {
    items: get('SELECT COUNT(*) AS c FROM inventory WHERE user_id = ?', id).c,
    collectionValue: get('SELECT COALESCE(SUM(it.base_value), 0) AS c FROM inventory i JOIN items it ON it.id = i.item_id WHERE i.user_id = ?', id).c,
    casesOpened: get('SELECT COUNT(*) AS c FROM case_openings WHERE user_id = ?', id).c,
    tradesCompleted: get("SELECT COUNT(*) AS c FROM trades WHERE (sender_id = ? OR receiver_id = ?) AND status = 'completed'", id, id).c,
    friends: get('SELECT COUNT(*) AS c FROM friendships WHERE user_id = ?', id).c,
    achievements: get('SELECT COUNT(*) AS c FROM user_achievements WHERE user_id = ?', id).c,
    listings: get("SELECT COUNT(*) AS c FROM listings WHERE seller_id = ? AND status = 'active'", id).c,
  };
  const ranked = leaderboardRows('all');
  const rankIndex = ranked.findIndex((r) => r.id === id);
  const rarityRows = all(
    'SELECT it.rarity, COUNT(*) AS c FROM inventory i JOIN items it ON it.id = i.item_id WHERE i.user_id = ? GROUP BY it.rarity',
    id,
  );
  const rarityCounts = Object.fromEntries(RARITIES.map((r) => [r, rarityRows.find((x) => x.rarity === r)?.c || 0]));
  const showcase = all(
    `SELECT it.id, it.name, it.category, it.rarity, it.quality, it.collection, it.base_value, it.color, it.accent, it.pattern, it.image_url, it.model_url
     FROM inventory i JOIN items it ON it.id = i.item_id WHERE i.user_id = ? ORDER BY it.base_value DESC LIMIT 8`,
    id,
  ).map((r) => ({ id: r.id, name: r.name, category: r.category, rarity: r.rarity, quality: r.quality, collection: r.collection, baseValue: r.base_value, color: r.color, accent: r.accent, pattern: r.pattern, imageUrl: r.image_url ?? null, modelUrl: r.model_url ?? null }));
  const mutual = req.user ? get(
    'SELECT COUNT(*) AS c FROM friendships f1 JOIN friendships f2 ON f1.friend_id = f2.friend_id WHERE f1.user_id = ? AND f2.user_id = ?',
    req.user.id, id,
  ).c : null;
  const activeListings = all(
    `SELECT l.id, l.price, l.created_at, it.id AS item_id, it.name, it.category, it.rarity, it.quality, it.collection, it.base_value, it.color, it.accent, it.pattern, it.image_url, it.model_url
     FROM listings l JOIN items it ON it.id = l.item_id WHERE l.seller_id = ? AND l.status = 'active' ORDER BY l.created_at DESC LIMIT 12`,
    id,
  ).map((r) => ({ id: r.id, price: r.price, createdAt: r.created_at, item: { id: r.item_id, name: r.name, category: r.category, rarity: r.rarity, quality: r.quality, collection: r.collection, baseValue: r.base_value, color: r.color, accent: r.accent, pattern: r.pattern, imageUrl: r.image_url ?? null, modelUrl: r.model_url ?? null } }));
  res.json({
    user: publicUser(u),
    stats: { ...stats, rank: rankIndex >= 0 ? rankIndex + 1 : null, mutualFriends: mutual },
    rarityCounts,
    showcase,
    activeListings,
    relation: rel,
  });
});

// ---------------- Notifications ----------------

router.get('/notifications', requireAuth, (req, res) => {
  const { limit, offset } = parsePagination(req.query, 20, 50);
  const total = get('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ?', req.user.id).c;
  const unread = get('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL', req.user.id).c;
  const rows = all('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?', req.user.id, limit, offset);
  res.json({
    total, unread, limit,
    items: rows.map((n) => {
      let data = {};
      try { data = JSON.parse(n.data || '{}'); } catch { /* ignore */ }
      return { id: n.id, type: n.type, data, readAt: n.read_at, createdAt: n.created_at };
    }),
  });
});

router.post('/notifications/read-all', requireAuth, (req, res) => {
  run('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', now(), req.user.id);
  res.json({ ok: true });
});

router.post('/notifications/:id/read', requireAuth, (req, res) => {
  run('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL', now(), Number(req.params.id), req.user.id);
  res.json({ ok: true });
});

// ---------------- Friends / blocks / reports ----------------

router.get('/friends', requireAuth, (req, res) => {
  const friends = all(
    `SELECT u.* FROM friendships f JOIN users u ON u.id = f.friend_id WHERE f.user_id = ?`,
    req.user.id,
  ).map((u) => publicUser(u));
  friends.sort((a, b) => Number(b.online) - Number(a.online) || a.username.localeCompare(b.username));
  const incoming = all(
    `SELECT fr.id AS request_id, fr.created_at AS request_created_at, u.* FROM friend_requests fr JOIN users u ON u.id = fr.from_id WHERE fr.to_id = ? AND fr.status = 'pending' ORDER BY fr.created_at DESC`,
    req.user.id,
  ).map((r) => ({ requestId: r.request_id, createdAt: r.request_created_at, user: publicUser(r) }));
  const outgoing = all(
    `SELECT fr.id AS request_id, fr.created_at AS request_created_at, u.* FROM friend_requests fr JOIN users u ON u.id = fr.to_id WHERE fr.from_id = ? AND fr.status = 'pending' ORDER BY fr.created_at DESC`,
    req.user.id,
  ).map((r) => ({ requestId: r.request_id, createdAt: r.request_created_at, user: publicUser(r) }));
  const blocked = all('SELECT u.* FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = ?', req.user.id).map((u) => publicUser(u));
  res.json({ friends, incoming, outgoing, blocked });
});

function acceptFriendRequest(requestId, actorId) {
  return tx(() => {
    const reqRow = get('SELECT * FROM friend_requests WHERE id = ?', requestId);
    if (!reqRow) err(404, 'REQUEST_NOT_FOUND');
    if (reqRow.to_id !== actorId) err(403, 'FORBIDDEN');
    if (reqRow.status !== 'pending') err(409, 'REQUEST_NOT_PENDING');
    if (isBlockedBetween(reqRow.from_id, reqRow.to_id)) err(403, 'USER_BLOCKED');
    const ts = now();
    run("UPDATE friend_requests SET status = 'accepted', updated_at = ? WHERE id = ?", ts, requestId);
    run('INSERT OR IGNORE INTO friendships(user_id, friend_id, created_at) VALUES (?, ?, ?)', reqRow.from_id, reqRow.to_id, ts);
    run('INSERT OR IGNORE INTO friendships(user_id, friend_id, created_at) VALUES (?, ?, ?)', reqRow.to_id, reqRow.from_id, ts);
    run("DELETE FROM friend_requests WHERE status = 'pending' AND ((from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?))", reqRow.from_id, reqRow.to_id, reqRow.to_id, reqRow.from_id);
    notify(reqRow.from_id, 'friend_accepted', { actor: get('SELECT username FROM users WHERE id = ?', actorId)?.username || '' });
    unlockAchievement(reqRow.from_id, 'first_friend');
    unlockAchievement(reqRow.to_id, 'first_friend');
    addXp(reqRow.from_id, 15);
    addXp(reqRow.to_id, 15);
    pushToUser(reqRow.from_id, { type: 'friends:update' });
    pushToUser(reqRow.to_id, { type: 'friends:update' });
    return { friend: publicUser(get('SELECT * FROM users WHERE id = ?', reqRow.from_id)) };
  });
}

router.post('/friends/request', requireAuth, rateLimit({ windowMs: 60000, max: 20, keyFn: (req) => `friendreq:${req.user.id}` }), asyncRoute(async (req, res) => {
  const { userId } = z.object({ userId: z.number().int().positive() }).parse(req.body);
  if (userId === req.user.id) err(400, 'CANNOT_ADD_SELF');
  const target = get('SELECT * FROM users WHERE id = ?', userId);
  if (!target || target.is_suspended) err(404, 'USER_NOT_FOUND');
  if (isBlockedBetween(req.user.id, userId)) err(403, 'USER_BLOCKED');
  if (areFriends(req.user.id, userId)) err(409, 'ALREADY_FRIENDS');
  const reverse = get("SELECT * FROM friend_requests WHERE from_id = ? AND to_id = ? AND status = 'pending'", userId, req.user.id);
  if (reverse) {
    const out = acceptFriendRequest(reverse.id, req.user.id);
    return res.json({ accepted: true, ...out });
  }
  const existing = get('SELECT * FROM friend_requests WHERE from_id = ? AND to_id = ?', req.user.id, userId);
  const ts = now();
  if (existing) {
    if (existing.status === 'pending') err(409, 'REQUEST_ALREADY_SENT');
    run("UPDATE friend_requests SET status = 'pending', created_at = ?, updated_at = ? WHERE id = ?", ts, ts, existing.id);
  } else {
    try {
      run("INSERT INTO friend_requests(from_id, to_id, status, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?)", req.user.id, userId, ts, ts);
    } catch {
      err(409, 'REQUEST_ALREADY_SENT');
    }
  }
  notify(userId, 'friend_request', { actor: req.user.username, actorId: req.user.id });
  pushToUser(userId, { type: 'friends:update' });
  return res.json({ ok: true });
}));

router.post('/friends/requests/:id/accept', requireAuth, asyncRoute(async (req, res) => {
  const out = acceptFriendRequest(Number(req.params.id), req.user.id);
  res.json(out);
}));

router.post('/friends/requests/:id/decline', requireAuth, asyncRoute(async (req, res) => {
  const requestId = Number(req.params.id);
  const reqRow = get('SELECT * FROM friend_requests WHERE id = ?', requestId);
  if (!reqRow) err(404, 'REQUEST_NOT_FOUND');
  if (reqRow.to_id !== req.user.id) err(403, 'FORBIDDEN');
  if (reqRow.status !== 'pending') err(409, 'REQUEST_NOT_PENDING');
  run("UPDATE friend_requests SET status = 'declined', updated_at = ? WHERE id = ?", now(), requestId);
  pushToUser(reqRow.from_id, { type: 'friends:update' });
  res.json({ ok: true });
}));

router.delete('/friends/:userId', requireAuth, asyncRoute(async (req, res) => {
  const otherId = Number(req.params.userId);
  tx(() => {
    run('DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)', req.user.id, otherId, otherId, req.user.id);
    run('DELETE FROM friend_requests WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)', req.user.id, otherId, otherId, req.user.id);
  });
  pushToUser(otherId, { type: 'friends:update' });
  res.json({ ok: true });
}));

router.post('/users/:id/block', requireAuth, asyncRoute(async (req, res) => {
  const targetId = Number(req.params.id);
  if (targetId === req.user.id) err(400, 'CANNOT_BLOCK_SELF');
  const target = get('SELECT id FROM users WHERE id = ?', targetId);
  if (!target) err(404, 'USER_NOT_FOUND');
  const ts = now();
  tx(() => {
    run('INSERT OR IGNORE INTO blocks(blocker_id, blocked_id, created_at) VALUES (?, ?, ?)', req.user.id, targetId, ts);
    run('DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)', req.user.id, targetId, targetId, req.user.id);
    run("DELETE FROM friend_requests WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)", req.user.id, targetId, targetId, req.user.id);
    // Cancel any open trade between the two users and release locked items.
    const trades = all("SELECT * FROM trades WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) AND status IN ('pending','open')", req.user.id, targetId, targetId, req.user.id);
    for (const t of trades) {
      run("UPDATE trades SET status = 'cancelled', updated_at = ? WHERE id = ?", ts, t.id);
      run('UPDATE inventory SET is_locked = 0 WHERE is_locked = 1 AND id IN (SELECT inventory_id FROM trade_items WHERE trade_id = ?)', t.id);
      pushToUser(t.sender_id, { type: 'trade:update', tradeId: t.id, status: 'cancelled' });
      pushToUser(t.receiver_id, { type: 'trade:update', tradeId: t.id, status: 'cancelled' });
    }
  });
  pushToUser(targetId, { type: 'friends:update' });
  res.json({ ok: true });
}));

router.delete('/users/:id/block', requireAuth, asyncRoute(async (req, res) => {
  run('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?', req.user.id, Number(req.params.id));
  res.json({ ok: true });
}));

router.post('/reports', requireAuth, rateLimit({ windowMs: 10 * 60 * 1000, max: 10, keyFn: (req) => `report:${req.user.id}` }), asyncRoute(async (req, res) => {
  const data = z.object({
    targetUserId: z.number().int().positive().optional(),
    reason: z.enum(['spam', 'harassment', 'scam', 'offensive', 'cheating', 'other']),
    details: z.string().max(600).optional().default(''),
  }).parse(req.body);
  if (data.targetUserId) {
    const target = get('SELECT id FROM users WHERE id = ?', data.targetUserId);
    if (!target) err(404, 'USER_NOT_FOUND');
  }
  const dup = data.targetUserId ? get("SELECT id FROM reports WHERE reporter_id = ? AND target_user_id = ? AND status = 'open'", req.user.id, data.targetUserId) : null;
  if (dup) err(409, 'REPORT_ALREADY_OPEN');
  run('INSERT INTO reports(reporter_id, target_user_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?)', req.user.id, data.targetUserId || null, data.reason, data.details.replace(/[\u0000-\u001f]/g, ' ').trim(), now());
  res.status(201).json({ ok: true });
}));

// ---------------- Chat ----------------

const BANNED_STEMS = ['fuck', 'shit', 'bitch', 'asshole', 'cunt', 'nigger', 'faggot', 'porn', 'хуй', 'хуе', 'пизд', 'бляд', 'блят', 'ебат', 'ебал', 'сука', 'нахуй', 'долбо', 'sikish', 'sikis', 'amcik', 'amcık', 'orospu', 'qotoq', 'jalap', 'gandon', 'blat'];

function moderate(body) {
  const text = body.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  const tokens = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  for (const token of tokens) {
    if (BANNED_STEMS.some((stem) => token.startsWith(stem))) return { ok: false };
  }
  return { ok: true, text };
}

function messageShape(m) {
  return { id: m.id, senderId: m.sender_id, receiverId: m.receiver_id, body: m.is_deleted ? '' : m.body, deleted: !!m.is_deleted, createdAt: m.created_at, readAt: m.read_at };
}

router.get('/chat/conversations', requireAuth, (req, res) => {
  const uid = req.user.id;
  const friends = all('SELECT u.* FROM friendships f JOIN users u ON u.id = f.friend_id WHERE f.user_id = ?', uid);
  const items = friends.map((u) => {
    const last = get('SELECT * FROM messages WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?) ORDER BY id DESC LIMIT 1', uid, u.id, u.id, uid);
    const unread = get('SELECT COUNT(*) AS c FROM messages WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL AND is_deleted = 0', u.id, uid).c;
    return {
      user: publicUser(u),
      lastMessage: last ? messageShape(last) : null,
      unread,
    };
  });
  items.sort((a, b) => (b.lastMessage?.createdAt || 0) - (a.lastMessage?.createdAt || 0));
  res.json({ items });
});

function chatAccess(req, res) {
  const otherId = Number(req.params.userId);
  const other = get('SELECT * FROM users WHERE id = ?', otherId);
  if (!other) err(404, 'USER_NOT_FOUND');
  if (!areFriends(req.user.id, otherId)) err(403, 'NOT_FRIENDS');
  if (isBlockedBetween(req.user.id, otherId)) err(403, 'USER_BLOCKED');
  return other;
}

router.get('/chat/:userId/messages', requireAuth, asyncRoute(async (req, res) => {
  const other = chatAccess(req, res);
  const uid = req.user.id;
  const limit = Math.min(60, Math.max(10, parseInt(req.query.limit, 10) || 40));
  const before = parseInt(req.query.before, 10);
  const rows = Number.isFinite(before)
    ? all('SELECT * FROM messages WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) AND id < ? ORDER BY id DESC LIMIT ?', uid, other.id, other.id, uid, before, limit)
    : all('SELECT * FROM messages WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?) ORDER BY id DESC LIMIT ?', uid, other.id, other.id, uid, limit);
  const hasMore = rows.length === limit;
  const items = rows.reverse().map(messageShape);
  const ts = now();
  const unreadUpdate = run('UPDATE messages SET read_at = ? WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL', ts, other.id, uid);
  if (unreadUpdate.changes > 0) pushToUser(other.id, { type: 'chat:read', by: uid });
  res.json({ friend: publicUser(other), items, hasMore });
}));

router.post('/chat/:userId/messages', requireAuth, rateLimit({ windowMs: 10000, max: 15, keyFn: (req) => `chat:${req.user.id}`, message: 'TOO_MANY_MESSAGES' }), asyncRoute(async (req, res) => {
  const other = chatAccess(req, res);
  const { body } = z.object({ body: z.string().min(1).max(500) }).parse(req.body);
  const mod = moderate(body);
  if (!mod.ok) err(400, 'MESSAGE_BLOCKED');
  if (mod.text.length === 0) err(400, 'MESSAGE_EMPTY');
  const ts = now();
  const result = run('INSERT INTO messages(sender_id, receiver_id, body, created_at) VALUES (?, ?, ?, ?)', req.user.id, other.id, mod.text, ts);
  const msg = messageShape(get('SELECT * FROM messages WHERE id = ?', result.lastInsertRowid));
  pushToUser(other.id, { type: 'chat:message', message: msg, user: publicUser(req.user) });
  pushToUser(req.user.id, { type: 'chat:message', message: msg, user: publicUser(other) });
  unlockAchievement(req.user.id, 'first_message');
  addXp(req.user.id, 2);
  res.status(201).json({ message: msg });
}));

router.post('/chat/:userId/typing', requireAuth, (req, res) => {
  const otherId = Number(req.params.userId);
  if (areFriends(req.user.id, otherId) && !isBlockedBetween(req.user.id, otherId)) {
    pushToUser(otherId, { type: 'chat:typing', from: req.user.id, username: req.user.username });
  }
  res.json({ ok: true });
});

export default router;
