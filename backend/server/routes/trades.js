import { Router } from 'express';
import { z } from 'zod';
import { get, all, run, tx } from '../db.js';
import { requireAuth } from '../auth.js';
import {
  err, now, asyncRoute, notify, addXp, unlockAchievement, progressMission, publicUser,
  isBlockedBetween, areFriends, itemAssets,
} from '../core.js';
import { pushToUser } from '../realtime.js';
import { rateLimit } from '../ratelimit.js';

const router = Router();
const TRADE_TTL_MS = 10 * 60 * 1000;

function participant(t, userId) {
  return t.sender_id === userId || t.receiver_id === userId;
}

function pushTrade(t, extra = {}) {
  const payload = { type: 'trade:update', tradeId: t.id, status: t.status, ...extra };
  pushToUser(t.sender_id, payload);
  pushToUser(t.receiver_id, payload);
}

export function expireTrades() {
  const rows = all("SELECT * FROM trades WHERE status = 'open' AND expires_at IS NOT NULL AND expires_at < ?", now());
  for (const t of rows) {
    const done = tx(() => {
      const ts = now();
      const upd = run("UPDATE trades SET status = 'expired', updated_at = ? WHERE id = ? AND status = 'open'", ts, t.id);
      if (upd.changes !== 1) return false;
      run('UPDATE inventory SET is_locked = 0 WHERE is_locked = 1 AND id IN (SELECT inventory_id FROM trade_items WHERE trade_id = ?)', t.id);
      notify(t.sender_id, 'trade_expired', { tradeId: t.id });
      notify(t.receiver_id, 'trade_expired', { tradeId: t.id });
      return true;
    });
    if (done) pushTrade({ ...t, status: 'expired' });
  }
  // Pending requests older than 24h auto-expire too.
  const stale = all("SELECT * FROM trades WHERE status = 'pending' AND created_at < ?", now() - 24 * 60 * 60 * 1000);
  for (const t of stale) {
    const upd = run("UPDATE trades SET status = 'expired', updated_at = ? WHERE id = ? AND status = 'pending'", now(), t.id);
    if (upd.changes === 1) pushTrade({ ...t, status: 'expired' });
  }
}

function tradeItems(tradeId) {
  return all(
    `SELECT ti.id AS trade_item_id, ti.inventory_id, ti.owner_id,
            it.id AS item_id, it.name, it.category, it.rarity, it.quality, it.collection, it.description,
            it.base_value, it.color, it.accent, it.pattern, it.image_url, it.model_url
     FROM trade_items ti
     JOIN inventory i ON i.id = ti.inventory_id
     JOIN items it ON it.id = i.item_id
     WHERE ti.trade_id = ? ORDER BY ti.id ASC`,
    tradeId,
  ).map((r) => ({
    tradeItemId: r.trade_item_id,
    inventoryId: r.inventory_id,
    ownerId: r.owner_id,
    item: {
      id: r.item_id, name: r.name, category: r.category, rarity: r.rarity, quality: r.quality, collection: r.collection,
      description: r.description, baseValue: r.base_value, color: r.color, accent: r.accent, pattern: r.pattern, ...itemAssets(r),
    },
  }));
}

function tradeDetail(t, viewerId) {
  const sender = get('SELECT * FROM users WHERE id = ?', t.sender_id);
  const receiver = get('SELECT * FROM users WHERE id = ?', t.receiver_id);
  const items = tradeItems(t.id);
  const senderItems = items.filter((i) => i.ownerId === t.sender_id);
  const receiverItems = items.filter((i) => i.ownerId === t.receiver_id);
  return {
    id: t.id,
    status: t.status,
    sender: publicUser(sender),
    receiver: publicUser(receiver),
    senderItems,
    receiverItems,
    senderConfirmed: !!t.sender_confirmed,
    receiverConfirmed: !!t.receiver_confirmed,
    myConfirmed: viewerId === t.sender_id ? !!t.sender_confirmed : !!t.receiver_confirmed,
    otherConfirmed: viewerId === t.sender_id ? !!t.receiver_confirmed : !!t.sender_confirmed,
    expiresAt: t.expires_at,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
    completedAt: t.completed_at,
    me: viewerId,
  };
}

function resetConfirmations(tradeId) {
  const ts = now();
  run("UPDATE trades SET sender_confirmed = 0, receiver_confirmed = 0, expires_at = ?, updated_at = ? WHERE id = ? AND status = 'open'", ts + TRADE_TTL_MS, ts, tradeId);
}

router.get('/trades', requireAuth, (req, res) => {
  expireTrades();
  const uid = req.user.id;
  const rows = all(
    `SELECT * FROM trades WHERE sender_id = ? OR receiver_id = ? ORDER BY (CASE WHEN status IN ('pending','open') THEN 0 ELSE 1 END), updated_at DESC LIMIT 40`,
    uid, uid,
  );
  const items = rows.map((t) => tradeDetail(t, uid));
  const active = items.filter((t) => t.status === 'pending' || t.status === 'open');
  const history = items.filter((t) => t.status !== 'pending' && t.status !== 'open');
  res.json({ active, history });
});

router.get('/trades/:id', requireAuth, (req, res) => {
  expireTrades();
  const t = get('SELECT * FROM trades WHERE id = ?', Number(req.params.id));
  if (!t) err(404, 'TRADE_NOT_FOUND');
  if (!participant(t, req.user.id)) err(403, 'FORBIDDEN');
  const detail = tradeDetail(t, req.user.id);
  detail.myItems = all(
    `SELECT i.id, i.item_id, it.name, it.category, it.rarity, it.quality, it.collection, it.description, it.base_value, it.color, it.accent, it.pattern, it.image_url, it.model_url
     FROM inventory i JOIN items it ON it.id = i.item_id
     WHERE i.user_id = ? AND i.is_locked = 0 AND i.is_listed = 0
     ORDER BY it.base_value DESC LIMIT 200`,
    req.user.id,
  ).map((r) => ({
    inventoryId: r.id,
    item: { id: r.item_id, name: r.name, category: r.category, rarity: r.rarity, quality: r.quality, collection: r.collection, description: r.description, baseValue: r.base_value, color: r.color, accent: r.accent, pattern: r.pattern, imageUrl: r.image_url ?? null, modelUrl: r.model_url ?? null },
  }));
  res.json({ trade: detail });
});

router.post('/trades', requireAuth, rateLimit({ windowMs: 10 * 60 * 1000, max: 12, keyFn: (req) => `trade:${req.user.id}` }), asyncRoute(async (req, res) => {
  const { receiverId } = z.object({ receiverId: z.number().int().positive() }).parse(req.body);
  if (receiverId === req.user.id) err(400, 'CANNOT_TRADE_SELF');
  const receiver = get('SELECT * FROM users WHERE id = ?', receiverId);
  if (!receiver) err(404, 'USER_NOT_FOUND');
  if (receiver.is_suspended) err(400, 'USER_UNAVAILABLE');
  if (isBlockedBetween(req.user.id, receiverId)) err(403, 'USER_BLOCKED');
  const existing = get(
    "SELECT id FROM trades WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) AND status IN ('pending','open')",
    req.user.id, receiverId, receiverId, req.user.id,
  );
  if (existing) err(409, 'TRADE_ALREADY_EXISTS', { tradeId: existing.id });
  const ts = now();
  const tradeId = tx(() => {
    const r = run("INSERT INTO trades(sender_id, receiver_id, status, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?)", req.user.id, receiverId, ts, ts);
    notify(receiverId, 'trade_request', { tradeId: r.lastInsertRowid, actor: req.user.username });
    return r.lastInsertRowid;
  });
  pushTrade({ id: tradeId, sender_id: req.user.id, receiver_id: receiverId, status: 'pending' });
  const t = get('SELECT * FROM trades WHERE id = ?', tradeId);
  res.status(201).json({ trade: tradeDetail(t, req.user.id) });
}));

router.post('/trades/:id/accept', requireAuth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const t = get('SELECT * FROM trades WHERE id = ?', id);
  if (!t) err(404, 'TRADE_NOT_FOUND');
  if (t.receiver_id !== req.user.id) err(403, 'FORBIDDEN');
  if (t.status !== 'pending') err(409, 'TRADE_NOT_PENDING');
  if (isBlockedBetween(t.sender_id, t.receiver_id)) err(403, 'USER_BLOCKED');
  const ts = now();
  run("UPDATE trades SET status = 'open', expires_at = ?, updated_at = ? WHERE id = ? AND status = 'pending'", ts + TRADE_TTL_MS, ts, id);
  notify(t.sender_id, 'trade_accepted', { tradeId: id, actor: req.user.username });
  pushTrade({ ...t, status: 'open' });
  res.json({ trade: tradeDetail(get('SELECT * FROM trades WHERE id = ?', id), req.user.id) });
}));

router.post('/trades/:id/decline', requireAuth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const t = get('SELECT * FROM trades WHERE id = ?', id);
  if (!t) err(404, 'TRADE_NOT_FOUND');
  if (t.receiver_id !== req.user.id) err(403, 'FORBIDDEN');
  if (t.status !== 'pending') err(409, 'TRADE_NOT_PENDING');
  run("UPDATE trades SET status = 'declined', updated_at = ? WHERE id = ? AND status = 'pending'", now(), id);
  notify(t.sender_id, 'trade_declined', { tradeId: id, actor: req.user.username });
  pushTrade({ ...t, status: 'declined' });
  res.json({ ok: true });
}));

router.post('/trades/:id/cancel', requireAuth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  let trade = null;
  tx(() => {
    const t = get('SELECT * FROM trades WHERE id = ?', id);
    if (!t) err(404, 'TRADE_NOT_FOUND');
    if (!participant(t, req.user.id)) err(403, 'FORBIDDEN');
    if (t.status !== 'pending' && t.status !== 'open') err(409, 'TRADE_NOT_ACTIVE');
    const ts = now();
    const upd = run("UPDATE trades SET status = 'cancelled', updated_at = ? WHERE id = ? AND status IN ('pending','open')", ts, id);
    if (upd.changes !== 1) err(409, 'TRADE_NOT_ACTIVE');
    run('UPDATE inventory SET is_locked = 0 WHERE is_locked = 1 AND id IN (SELECT inventory_id FROM trade_items WHERE trade_id = ?)', id);
    const other = t.sender_id === req.user.id ? t.receiver_id : t.sender_id;
    notify(other, 'trade_cancelled', { tradeId: id, actor: req.user.username });
    trade = { ...t, status: 'cancelled' };
  });
  pushTrade(trade);
  res.json({ ok: true });
}));

router.post('/trades/:id/items', requireAuth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const { inventoryId } = z.object({ inventoryId: z.number().int().positive() }).parse(req.body);
  let trade;
  tx(() => {
    const t = get('SELECT * FROM trades WHERE id = ?', id);
    if (!t) err(404, 'TRADE_NOT_FOUND');
    if (!participant(t, req.user.id)) err(403, 'FORBIDDEN');
    if (t.status !== 'open') err(409, 'TRADE_NOT_OPEN');
    if (t.expires_at && t.expires_at < now()) err(409, 'TRADE_EXPIRED');
    const already = get('SELECT id FROM trade_items WHERE trade_id = ? AND inventory_id = ?', id, inventoryId);
    if (already) { trade = t; return; }
    const inv = get('SELECT * FROM inventory WHERE id = ?', inventoryId);
    if (!inv || inv.user_id !== req.user.id) err(404, 'INVENTORY_NOT_FOUND');
    if (inv.is_listed) err(409, 'ITEM_LISTED');
    if (inv.is_locked) err(409, 'ITEM_LOCKED');
    const count = get('SELECT COUNT(*) AS c FROM trade_items ti JOIN inventory i ON i.id = ti.inventory_id WHERE ti.trade_id = ? AND ti.owner_id = ?', id, req.user.id).c;
    if (count >= 10) err(400, 'TRADE_ITEM_LIMIT');
    const lock = run('UPDATE inventory SET is_locked = 1 WHERE id = ? AND user_id = ? AND is_locked = 0 AND is_listed = 0', inventoryId, req.user.id);
    if (lock.changes !== 1) err(409, 'ITEM_NOT_AVAILABLE');
    run('INSERT INTO trade_items(trade_id, inventory_id, owner_id) VALUES (?, ?, ?)', id, inventoryId, req.user.id);
    resetConfirmations(id);
    const other = t.sender_id === req.user.id ? t.receiver_id : t.sender_id;
    notify(other, 'trade_item_added', { tradeId: id, actor: req.user.username });
    trade = t;
  });
  pushTrade(trade);
  res.json({ trade: tradeDetail(get('SELECT * FROM trades WHERE id = ?', id), req.user.id) });
}));

router.delete('/trades/:id/items/:tradeItemId', requireAuth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const tradeItemId = Number(req.params.tradeItemId);
  let trade;
  tx(() => {
    const t = get('SELECT * FROM trades WHERE id = ?', id);
    if (!t) err(404, 'TRADE_NOT_FOUND');
    if (!participant(t, req.user.id)) err(403, 'FORBIDDEN');
    if (t.status !== 'open') err(409, 'TRADE_NOT_OPEN');
    const ti = get('SELECT * FROM trade_items WHERE id = ? AND trade_id = ?', tradeItemId, id);
    if (!ti) err(404, 'TRADE_ITEM_NOT_FOUND');
    if (ti.owner_id !== req.user.id) err(403, 'FORBIDDEN');
    run('DELETE FROM trade_items WHERE id = ?', tradeItemId);
    run('UPDATE inventory SET is_locked = 0 WHERE id = ? AND user_id = ?', ti.inventory_id, req.user.id);
    resetConfirmations(id);
    const other = t.sender_id === req.user.id ? t.receiver_id : t.sender_id;
    notify(other, 'trade_item_removed', { tradeId: id, actor: req.user.username });
    trade = t;
  });
  pushTrade(trade);
  res.json({ trade: tradeDetail(get('SELECT * FROM trades WHERE id = ?', id), req.user.id) });
}));

router.post('/trades/:id/confirm', requireAuth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  let trade;
  tx(() => {
    const t = get('SELECT * FROM trades WHERE id = ?', id);
    if (!t) err(404, 'TRADE_NOT_FOUND');
    if (!participant(t, req.user.id)) err(403, 'FORBIDDEN');
    if (t.status !== 'open') err(409, 'TRADE_NOT_OPEN');
    if (t.expires_at && t.expires_at < now()) err(409, 'TRADE_EXPIRED');
    if (isBlockedBetween(t.sender_id, t.receiver_id)) err(403, 'USER_BLOCKED');

    const items = tradeItems(id);
    if (items.length === 0) err(400, 'TRADE_EMPTY');

    const ts = now();
    const isSender = req.user.id === t.sender_id;
    const senderConfirmed = isSender ? 1 : t.sender_confirmed;
    const receiverConfirmed = isSender ? t.receiver_confirmed : 1;
    run('UPDATE trades SET sender_confirmed = ?, receiver_confirmed = ?, updated_at = ? WHERE id = ? AND status = ?', senderConfirmed, receiverConfirmed, ts, id, 'open');

    if (senderConfirmed && receiverConfirmed) {
      // Execute the swap atomically. Every transfer is conditional on the current owner
      // still holding the locked item, so a duplicated or concurrent transfer cannot happen.
      for (const entry of items) {
        const inv = get('SELECT * FROM inventory WHERE id = ?', entry.inventoryId);
        if (!inv) err(409, 'TRADE_ITEM_INVALID');
        if (inv.user_id !== entry.ownerId) err(409, 'TRADE_ITEM_INVALID');
        if (!inv.is_locked || inv.is_listed) err(409, 'TRADE_ITEM_INVALID');
        const toUser = entry.ownerId === t.sender_id ? t.receiver_id : t.sender_id;
        const upd = run(
          "UPDATE inventory SET user_id = ?, acquired_from = 'trade', ref = ?, is_locked = 0, is_listed = 0, favorite = 0, created_at = ? WHERE id = ? AND user_id = ? AND is_locked = 1 AND is_listed = 0",
          toUser, `trade:${id}`, ts, entry.inventoryId, entry.ownerId,
        );
        if (upd.changes !== 1) err(409, 'TRADE_ITEM_INVALID');
      }
      const done = run("UPDATE trades SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ? AND status = 'open'", ts, ts, id);
      if (done.changes !== 1) err(409, 'TRADE_NOT_OPEN');
      for (const uid of [t.sender_id, t.receiver_id]) {
        notify(uid, 'trade_completed', { tradeId: id });
        addXp(uid, 30);
        progressMission(uid, 'trade_friend');
        unlockAchievement(uid, 'first_trade');
      }
      trade = { ...t, status: 'completed' };
    } else {
      const other = isSender ? t.receiver_id : t.sender_id;
      notify(other, 'trade_confirm_needed', { tradeId: id, actor: req.user.username });
      trade = { ...t, status: 'open' };
    }
  });
  pushTrade(trade);
  res.json({ trade: tradeDetail(get('SELECT * FROM trades WHERE id = ?', id), req.user.id) });
}));

export default router;
