import express, { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { get, all, run, tx, getSetting, setSetting, getJsonSetting, UPLOADS_DIR } from '../db.js';
import { requireAdmin } from '../auth.js';
import {
  err, now, dayStr, asyncRoute, changeBalance, notify, adminLog, parsePagination, publicUser, getBalance, likePattern,
} from '../core.js';
import { CATEGORIES, RARITIES, RARITY_INFO, DEFAULT_SETTINGS } from '../constants.js';
import { onlineCount, pushToUser, broadcast } from '../realtime.js';
import { botOfferFor } from './market.js';

const router = Router();
router.use(requireAdmin);

const DAY = 86400000;
const startOfToday = () => Date.parse(`${dayStr()}T00:00:00.000Z`);

// ---------------- Dashboard ----------------

router.get('/stats', (_req, res) => {
  const today = startOfToday();
  const totals = {
    users: get("SELECT COUNT(*) AS c FROM users WHERE role = 'user'").c,
    admins: get("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'").c,
    suspended: get('SELECT COUNT(*) AS c FROM users WHERE is_suspended = 1').c,
    online: onlineCount(),
    active7d: get('SELECT COUNT(*) AS c FROM users WHERE last_seen >= ?', now() - 7 * DAY).c,
    newToday: get('SELECT COUNT(*) AS c FROM users WHERE created_at >= ?', today).c,
    casesOpened: get('SELECT COUNT(*) AS c FROM case_openings').c,
    casesOpenedToday: get('SELECT COUNT(*) AS c FROM case_openings WHERE created_at >= ?', today).c,
    inventoryItems: get('SELECT COUNT(*) AS c FROM inventory').c,
    catalogItems: get('SELECT COUNT(*) AS c FROM items').c,
    creditsSupply: get('SELECT COALESCE(SUM(credits), 0) AS c FROM balances').c,
    inventoryValue: get('SELECT COALESCE(SUM(it.base_value), 0) AS c FROM inventory i JOIN items it ON it.id = i.item_id').c,
    activeListings: get("SELECT COUNT(*) AS c FROM listings WHERE status = 'active'").c,
    soldListings: get("SELECT COUNT(*) AS c FROM listings WHERE status = 'sold'").c,
    tradesCompleted: get("SELECT COUNT(*) AS c FROM trades WHERE status = 'completed'").c,
    openTrades: get("SELECT COUNT(*) AS c FROM trades WHERE status IN ('pending','open')").c,
    openReports: get("SELECT COUNT(*) AS c FROM reports WHERE status = 'open'").c,
    creditsEarnedToday: get('SELECT COALESCE(SUM(amount), 0) AS c FROM transactions WHERE created_at >= ? AND amount > 0', today).c,
    creditsSpentToday: get('SELECT COALESCE(SUM(-amount), 0) AS c FROM transactions WHERE created_at >= ? AND amount < 0', today).c,
    messages: get('SELECT COUNT(*) AS c FROM messages').c,
    botStock: get('SELECT COUNT(*) AS c FROM bot_stock WHERE sold = 0').c,
  };
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const start = today - i * DAY;
    const end = start + DAY;
    days.push({
      day: dayStr(start),
      signups: get('SELECT COUNT(*) AS c FROM users WHERE created_at >= ? AND created_at < ?', start, end).c,
      openings: get('SELECT COUNT(*) AS c FROM case_openings WHERE created_at >= ? AND created_at < ?', start, end).c,
      volume: get("SELECT COALESCE(SUM(price), 0) AS c FROM listings WHERE status = 'sold' AND sold_at >= ? AND sold_at < ?", start, end).c,
    });
  }
  const txByType = all('SELECT type, COUNT(*) AS c, COALESCE(SUM(amount), 0) AS total FROM transactions GROUP BY type ORDER BY c DESC');
  const recentUsers = all('SELECT * FROM users ORDER BY created_at DESC LIMIT 6').map((u) => publicUser(u, { credits: getBalance(u.id), suspended: !!u.is_suspended }));
  const recentLogs = all('SELECT al.*, u.username AS admin_username FROM admin_logs al JOIN users u ON u.id = al.admin_id ORDER BY al.created_at DESC LIMIT 8').map((l) => ({
    id: l.id, action: l.action, targetType: l.target_type, targetId: l.target_id, admin: l.admin_username, createdAt: l.created_at,
    details: safeJson(l.details),
  }));
  res.json({ totals, days, txByType, recentUsers, recentLogs });
});

function safeJson(text) {
  try { return JSON.parse(text || '{}'); } catch { return {}; }
}

// ---------------- Users ----------------

router.get('/users', (req, res) => {
  const { page, limit, offset } = parsePagination(req.query, 20, 100);
  const where = ['1 = 1'];
  const params = [];
  const q = String(req.query.q || '').trim().slice(0, 40);
  if (q) {
    where.push("(u.username LIKE ? ESCAPE '\\' COLLATE NOCASE OR CAST(u.id AS TEXT) = ? OR u.email LIKE ? ESCAPE '\\' COLLATE NOCASE OR u.admin_code = ?)");
    params.push(likePattern(q), q, likePattern(q), q);
  }
  if (req.query.filter === 'suspended') where.push('u.is_suspended = 1');
  if (req.query.filter === 'admin') where.push("u.role = 'admin'");
  if (req.query.filter === 'active') where.push('u.last_seen >= ' + (now() - 7 * DAY));
  const total = get(`SELECT COUNT(*) AS c FROM users u WHERE ${where.join(' AND ')}`, ...params).c;
  const rows = all(
    `SELECT u.*, b.credits AS credits,
       (SELECT COUNT(*) FROM inventory i WHERE i.user_id = u.id) AS item_count,
       (SELECT COALESCE(SUM(it.base_value), 0) FROM inventory i JOIN items it ON it.id = i.item_id WHERE i.user_id = u.id) AS collection_value,
       (SELECT COUNT(*) FROM case_openings o WHERE o.user_id = u.id) AS openings
     FROM users u LEFT JOIN balances b ON b.user_id = u.id
     WHERE ${where.join(' AND ')} ORDER BY u.id DESC LIMIT ? OFFSET ?`,
    ...params, limit, offset,
  );
  res.json({
    page, limit, total,
    items: rows.map((u) => publicUser(u, {
      credits: u.credits || 0, suspended: !!u.is_suspended, email: u.email || '', adminCode: u.admin_code || undefined,
      suspendReason: u.suspend_reason || '', itemCount: u.item_count, collectionValue: u.collection_value, openings: u.openings,
      lastSeen: u.last_seen,
    })),
  });
});

router.get('/users/:id', (req, res) => {
  const id = Number(req.params.id);
  const u = get('SELECT * FROM users WHERE id = ?', id);
  if (!u) err(404, 'USER_NOT_FOUND');
  const transactions = all('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 25', id).map((t) => ({
    id: t.id, type: t.type, amount: t.amount, balanceAfter: t.balance_after, ref: t.ref, meta: safeJson(t.meta), createdAt: t.created_at,
  }));
  const inventory = all(
    `SELECT i.id, i.created_at, i.acquired_from, i.is_listed, i.is_locked, it.name, it.rarity, it.base_value, it.category
     FROM inventory i JOIN items it ON it.id = i.item_id WHERE i.user_id = ? ORDER BY it.base_value DESC LIMIT 10`,
    id,
  );
  const stats = {
    credits: getBalance(id),
    items: get('SELECT COUNT(*) AS c FROM inventory WHERE user_id = ?', id).c,
    collectionValue: get('SELECT COALESCE(SUM(it.base_value), 0) AS c FROM inventory i JOIN items it ON it.id = i.item_id WHERE i.user_id = ?', id).c,
    casesOpened: get('SELECT COUNT(*) AS c FROM case_openings WHERE user_id = ?', id).c,
    trades: get("SELECT COUNT(*) AS c FROM trades WHERE (sender_id = ? OR receiver_id = ?) AND status = 'completed'", id, id).c,
    listings: get("SELECT COUNT(*) AS c FROM listings WHERE seller_id = ? AND status = 'active'", id).c,
    friends: get('SELECT COUNT(*) AS c FROM friendships WHERE user_id = ?', id).c,
  };
  const dailyTotal = get('SELECT COALESCE(SUM(amount), 0) AS c FROM daily_rewards WHERE user_id = ?', id).c;
  const dailyCount = get('SELECT COUNT(*) AS c FROM daily_rewards WHERE user_id = ?', id).c;
  res.json({
    user: publicUser(u, {
      credits: stats.credits, suspended: !!u.is_suspended, email: u.email || '', adminCode: u.admin_code || undefined,
      suspendReason: u.suspend_reason || '', emailVerified: !!u.email_verified,
    }),
    stats: { ...stats, dailyTotal, dailyCount },
    transactions,
    inventory: inventory.map((i) => ({ id: i.id, name: i.name, rarity: i.rarity, baseValue: i.base_value, category: i.category, acquiredFrom: i.acquired_from, listed: !!i.is_listed, locked: !!i.is_locked, createdAt: i.created_at })),
  });
});

router.post('/users/:id/balance', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const { amount, note } = z.object({
    amount: z.number().int().min(-1_000_000).max(1_000_000).refine((v) => v !== 0),
    note: z.string().max(200).optional().default(''),
  }).parse(req.body);
  const target = get('SELECT * FROM users WHERE id = ?', id);
  if (!target) err(404, 'USER_NOT_FOUND');
  const balance = tx(() => {
    const after = changeBalance(id, amount, amount > 0 ? 'admin_add' : 'admin_remove', 'admin', { note, admin: req.user.username });
    notify(id, 'admin_balance', { amount, note });
    pushToUser(id, { type: 'balance', credits: after });
    adminLog(req.user.id, amount > 0 ? 'balance_add' : 'balance_remove', 'user', id, { amount, note, username: target.username, balanceAfter: after });
    return after;
  });
  res.json({ balance });
}));

router.post('/users/:id/suspend', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const { suspend, reason } = z.object({ suspend: z.boolean(), reason: z.string().max(300).optional().default('') }).parse(req.body);
  const target = get('SELECT * FROM users WHERE id = ?', id);
  if (!target) err(404, 'USER_NOT_FOUND');
  if (target.id === req.user.id) err(400, 'CANNOT_SUSPEND_SELF');
  if (target.role === 'admin') err(400, 'CANNOT_SUSPEND_ADMIN');
  run('UPDATE users SET is_suspended = ?, suspend_reason = ? WHERE id = ?', suspend ? 1 : 0, suspend ? (reason.trim() || 'Terms violation') : null, id);
  adminLog(req.user.id, suspend ? 'user_suspend' : 'user_reactivate', 'user', id, { username: target.username, reason });
  notify(id, suspend ? 'account_suspended' : 'account_reactivated', { reason });
  pushToUser(id, { type: suspend ? 'account_suspended' : 'account_reactivated' });
  res.json({ ok: true, suspended: suspend });
}));

router.post('/users/:id/role', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const { role } = z.object({ role: z.enum(['user', 'admin']) }).parse(req.body);
  const target = get('SELECT * FROM users WHERE id = ?', id);
  if (!target) err(404, 'USER_NOT_FOUND');
  if (target.id === req.user.id) err(400, 'CANNOT_CHANGE_OWN_ROLE');
  run('UPDATE users SET role = ? WHERE id = ?', role, id);
  adminLog(req.user.id, 'role_change', 'user', id, { username: target.username, from: target.role, to: role });
  res.json({ ok: true });
}));

// ---------------- Cases ----------------

router.get('/cases', (_req, res) => {
  const cases = all('SELECT * FROM cases ORDER BY sort_order ASC, price ASC');
  res.json({
    items: cases.map((c) => ({
      id: c.id, slug: c.slug, price: c.price, sortOrder: c.sort_order, active: !!c.is_active, animation: c.animation,
      baseColor: c.base_color, glowColor: c.glow_color, bgFrom: c.bg_from, bgTo: c.bg_to,
      poolCount: get('SELECT COUNT(*) AS c FROM case_pool WHERE case_id = ?', c.id).c,
      openings: get('SELECT COUNT(*) AS c FROM case_openings WHERE case_id = ?', c.id).c,
    })),
  });
});

const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

router.post('/cases', asyncRoute(async (req, res) => {
  const data = z.object({
    slug: z.string().regex(/^[a-z0-9-]{3,30}$/),
    price: z.number().int().min(1).max(1_000_000),
    baseColor: colorSchema.optional().default('#1f2937'),
    glowColor: colorSchema.optional().default('#ffd700'),
    bgFrom: colorSchema.optional().default('#0a0a0a'),
    bgTo: colorSchema.optional().default('#2b2107'),
    animation: z.string().max(20).optional().default('burst'),
    sortOrder: z.number().int().min(0).max(999).optional().default(50),
  }).parse(req.body);
  if (get('SELECT id FROM cases WHERE slug = ?', data.slug)) err(409, 'SLUG_TAKEN');
  const r = run(
    "INSERT INTO cases(slug, price, sort_order, base_color, glow_color, bg_from, bg_to, animation, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
    data.slug, data.price, data.sortOrder, data.baseColor, data.glowColor, data.bgFrom, data.bgTo, data.animation, now(),
  );
  adminLog(req.user.id, 'case_create', 'case', r.lastInsertRowid, { slug: data.slug, price: data.price });
  res.status(201).json({ id: r.lastInsertRowid });
}));

router.patch('/cases/:id', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const c = get('SELECT * FROM cases WHERE id = ?', id);
  if (!c) err(404, 'CASE_NOT_FOUND');
  const data = z.object({
    price: z.number().int().min(1).max(1_000_000).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
    glowColor: colorSchema.optional(),
    baseColor: colorSchema.optional(),
    animation: z.string().max(20).optional(),
  }).parse(req.body);
  const sets = []; const params = [];
  if (data.price !== undefined) { sets.push('price = ?'); params.push(data.price); }
  if (data.isActive !== undefined) { sets.push('is_active = ?'); params.push(data.isActive ? 1 : 0); }
  if (data.sortOrder !== undefined) { sets.push('sort_order = ?'); params.push(data.sortOrder); }
  if (data.glowColor !== undefined) { sets.push('glow_color = ?'); params.push(data.glowColor); }
  if (data.baseColor !== undefined) { sets.push('base_color = ?'); params.push(data.baseColor); }
  if (data.animation !== undefined) { sets.push('animation = ?'); params.push(data.animation); }
  if (sets.length) run(`UPDATE cases SET ${sets.join(', ')} WHERE id = ?`, ...params, id);
  adminLog(req.user.id, 'case_update', 'case', id, data);
  res.json({ ok: true });
}));

router.get('/cases/:id/pool', (req, res) => {
  const id = Number(req.params.id);
  const c = get('SELECT * FROM cases WHERE id = ?', id);
  if (!c) err(404, 'CASE_NOT_FOUND');
  const rows = all(
    `SELECT cp.item_id, cp.weight, it.name, it.rarity, it.category, it.base_value, it.color, it.accent, it.image_url
     FROM case_pool cp JOIN items it ON it.id = cp.item_id WHERE cp.case_id = ? ORDER BY it.rarity DESC, it.base_value DESC`,
    id,
  );
  const total = rows.reduce((s, r) => s + r.weight, 0) || 1;
  res.json({
    case: { id: c.id, slug: c.slug, price: c.price },
    items: rows.map((r) => ({ itemId: r.item_id, weight: r.weight, probability: r.weight / total, name: r.name, rarity: r.rarity, category: r.category, baseValue: r.base_value, color: r.color, accent: r.accent, imageUrl: r.image_url ?? null })),
    totalWeight: total,
  });
});

router.put('/cases/:id/pool', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const c = get('SELECT * FROM cases WHERE id = ?', id);
  if (!c) err(404, 'CASE_NOT_FOUND');
  const { items } = z.object({
    items: z.array(z.object({ itemId: z.number().int().positive(), weight: z.number().int().min(1).max(10_000_000) })).min(1).max(60),
  }).parse(req.body);
  const seen = new Set();
  for (const it of items) {
    if (seen.has(it.itemId)) err(400, 'DUPLICATE_ITEM');
    seen.add(it.itemId);
    if (!get('SELECT id FROM items WHERE id = ?', it.itemId)) err(400, 'ITEM_NOT_FOUND');
  }
  tx(() => {
    run('DELETE FROM case_pool WHERE case_id = ?', id);
    for (const it of items) run('INSERT INTO case_pool(case_id, item_id, weight) VALUES (?, ?, ?)', id, it.itemId, it.weight);
  });
  adminLog(req.user.id, 'case_pool_update', 'case', id, { items: items.length });
  res.json({ ok: true });
}));

router.delete('/cases/:id', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const c = get('SELECT * FROM cases WHERE id = ?', id);
  if (!c) err(404, 'CASE_NOT_FOUND');
  const openings = get('SELECT COUNT(*) AS c FROM case_openings WHERE case_id = ?', id).c;
  if (openings > 0) {
    run('UPDATE cases SET is_active = 0 WHERE id = ?', id);
    adminLog(req.user.id, 'case_deactivate', 'case', id, { slug: c.slug });
    return res.json({ ok: true, deactivated: true });
  }
  run('DELETE FROM cases WHERE id = ?', id);
  adminLog(req.user.id, 'case_delete', 'case', id, { slug: c.slug });
  return res.json({ ok: true, deleted: true });
}));

// ---------------- Items ----------------

router.get('/items', (req, res) => {
  const { page, limit, offset } = parsePagination(req.query, 20, 100);
  const where = ['1 = 1'];
  const params = [];
  const q = String(req.query.q || '').trim().slice(0, 40);
  if (q) { where.push("name LIKE ? ESCAPE '\\'"); params.push(likePattern(q)); }
  if (req.query.category && CATEGORIES.includes(String(req.query.category))) { where.push('category = ?'); params.push(String(req.query.category)); }
  if (req.query.rarity && RARITIES.includes(String(req.query.rarity))) { where.push('rarity = ?'); params.push(String(req.query.rarity)); }
  const total = get(`SELECT COUNT(*) AS c FROM items WHERE ${where.join(' AND ')}`, ...params).c;
  const rows = all(`SELECT * FROM items WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ? OFFSET ?`, ...params, limit, offset);
  res.json({
    page, limit, total,
    items: rows.map((r) => ({
      id: r.id, name: r.name, category: r.category, rarity: r.rarity, quality: r.quality, collection: r.collection, description: r.description,
      baseValue: r.base_value, color: r.color, accent: r.accent, pattern: r.pattern, imageUrl: r.image_url ?? null, modelUrl: r.model_url ?? null, active: !!r.is_active,
      inPools: get('SELECT COUNT(*) AS c FROM case_pool WHERE item_id = ?', r.id).c,
      owned: get('SELECT COUNT(*) AS c FROM inventory WHERE item_id = ?', r.id).c,
    })),
  });
});

router.post('/items', asyncRoute(async (req, res) => {
  const data = z.object({
    name: z.string().trim().min(3).max(80),
    category: z.enum(CATEGORIES),
    rarity: z.enum(RARITIES),
    quality: z.string().max(30).optional().default('Factory New'),
    collection: z.string().trim().max(40).optional().default('Custom Series'),
    description: z.string().max(300).optional().default(''),
    baseValue: z.number().int().min(1).max(1_000_000),
    color: colorSchema,
  }).parse(req.body);
  const r = run(
    'INSERT INTO items(name, category, rarity, quality, collection, description, base_value, color, accent, pattern, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
    data.name, data.category, data.rarity, data.quality, data.collection, data.description, data.baseValue, data.color, RARITY_INFO[data.rarity].color, Math.floor(Math.random() * 1000), now(),
  );
  adminLog(req.user.id, 'item_create', 'item', r.lastInsertRowid, { name: data.name, baseValue: data.baseValue });
  res.status(201).json({ id: r.lastInsertRowid });
}));

router.patch('/items/:id', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const it = get('SELECT * FROM items WHERE id = ?', id);
  if (!it) err(404, 'ITEM_NOT_FOUND');
  const data = z.object({
    name: z.string().trim().min(3).max(80).optional(),
    baseValue: z.number().int().min(1).max(1_000_000).optional(),
    isActive: z.boolean().optional(),
    quality: z.string().max(30).optional(),
    description: z.string().max(300).optional(),
    imageUrl: assetUrlSchema('image').nullable().optional(),
    modelUrl: modelUrlSchema.nullable().optional(),
  }).parse(req.body);
  const sets = []; const params = [];
  if (data.name !== undefined) { sets.push('name = ?'); params.push(data.name); }
  if (data.baseValue !== undefined) { sets.push('base_value = ?'); params.push(data.baseValue); }
  if (data.isActive !== undefined) { sets.push('is_active = ?'); params.push(data.isActive ? 1 : 0); }
  if (data.quality !== undefined) { sets.push('quality = ?'); params.push(data.quality); }
  if (data.description !== undefined) { sets.push('description = ?'); params.push(data.description); }
  if (data.imageUrl !== undefined) { sets.push('image_url = ?'); params.push(data.imageUrl || null); }
  if (data.modelUrl !== undefined) { sets.push('model_url = ?'); params.push(data.modelUrl || null); }
  if (sets.length) run(`UPDATE items SET ${sets.join(', ')} WHERE id = ?`, ...params, id);
  if (data.imageUrl !== undefined) cleanupItemUploads(id, data.imageUrl);
  adminLog(req.user.id, 'item_update', 'item', id, data);
  res.json({ ok: true });
}));

router.delete('/items/:id', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const it = get('SELECT * FROM items WHERE id = ?', id);
  if (!it) err(404, 'ITEM_NOT_FOUND');
  const referenced = get('SELECT COUNT(*) AS c FROM inventory WHERE item_id = ?', id).c
    + get('SELECT COUNT(*) AS c FROM case_openings WHERE item_id = ?', id).c
    + get('SELECT COUNT(*) AS c FROM listings WHERE item_id = ?', id).c
    + get('SELECT COUNT(*) AS c FROM bot_stock WHERE item_id = ?', id).c;
  if (referenced > 0) {
    run('UPDATE items SET is_active = 0 WHERE id = ?', id);
    run('DELETE FROM case_pool WHERE item_id = ?', id);
    adminLog(req.user.id, 'item_deactivate', 'item', id, { name: it.name });
    return res.json({ ok: true, deactivated: true });
  }
  run('DELETE FROM items WHERE id = ?', id);
  adminLog(req.user.id, 'item_delete', 'item', id, { name: it.name });
  return res.json({ ok: true, deleted: true });
}));

// ---------------- Marketplace listings ----------------

router.get('/listings', (req, res) => {
  const { page, limit, offset } = parsePagination(req.query, 20, 100);
  const status = ['active', 'sold', 'cancelled'].includes(String(req.query.status)) ? String(req.query.status) : 'active';
  const total = get('SELECT COUNT(*) AS c FROM listings WHERE status = ?', status).c;
  const rows = all(
    `SELECT l.*, it.name AS item_name, it.rarity, it.base_value, s.username AS seller_username, b.username AS buyer_username
     FROM listings l JOIN items it ON it.id = l.item_id JOIN users s ON s.id = l.seller_id LEFT JOIN users b ON b.id = l.buyer_id
     WHERE l.status = ? ORDER BY l.created_at DESC LIMIT ? OFFSET ?`,
    status, limit, offset,
  );
  res.json({
    page, limit, total, status,
    items: rows.map((l) => ({
      id: l.id, price: l.price, status: l.status, createdAt: l.created_at, soldAt: l.sold_at,
      itemName: l.item_name, rarity: l.rarity, baseValue: l.base_value, seller: l.seller_username, buyer: l.buyer_username || null,
      inventoryId: l.inventory_id,
    })),
  });
});

router.delete('/listings/:id', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  let ownerId = null;
  tx(() => {
    const l = get('SELECT * FROM listings WHERE id = ?', id);
    if (!l) err(404, 'LISTING_NOT_FOUND');
    if (l.status !== 'active') err(409, 'LISTING_NOT_ACTIVE');
    run("UPDATE listings SET status = 'cancelled', sold_at = ? WHERE id = ?", now(), id);
    run('UPDATE inventory SET is_listed = 0 WHERE id = ? AND is_listed = 1', l.inventory_id);
    ownerId = l.seller_id;
    adminLog(req.user.id, 'listing_cancel', 'listing', id, { sellerId: l.seller_id, price: l.price });
  });
  pushToUser(ownerId, { type: 'market:removed', listingId: id });
  broadcast({ type: 'market:removed', listingId: id });
  res.json({ ok: true });
}));

// ---------------- Reports ----------------

router.get('/reports', (req, res) => {
  const status = ['open', 'resolved', 'dismissed'].includes(String(req.query.status)) ? String(req.query.status) : 'open';
  const rows = all(
    `SELECT r.*, rep.username AS reporter_username, tgt.username AS target_username, res.username AS resolver_username
     FROM reports r JOIN users rep ON rep.id = r.reporter_id LEFT JOIN users tgt ON tgt.id = r.target_user_id LEFT JOIN users res ON res.id = r.resolved_by
     WHERE r.status = ? ORDER BY r.created_at DESC LIMIT 100`,
    status,
  );
  res.json({
    items: rows.map((r) => ({
      id: r.id, reason: r.reason, details: r.details, status: r.status, createdAt: r.created_at, resolvedAt: r.resolved_at,
      reporter: { id: r.reporter_id, username: r.reporter_username },
      target: r.target_user_id ? { id: r.target_user_id, username: r.target_username } : null,
      resolver: r.resolver_username || null, note: r.resolution_note || '',
    })),
  });
});

router.post('/reports/:id/resolve', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const { status, note } = z.object({ status: z.enum(['resolved', 'dismissed']), note: z.string().max(300).optional().default('') }).parse(req.body);
  const r = get('SELECT * FROM reports WHERE id = ?', id);
  if (!r) err(404, 'REPORT_NOT_FOUND');
  if (r.status !== 'open') err(409, 'REPORT_CLOSED');
  run('UPDATE reports SET status = ?, resolved_by = ?, resolved_at = ?, resolution_note = ? WHERE id = ?', status, req.user.id, now(), note, id);
  adminLog(req.user.id, 'report_resolve', 'report', id, { status, note, targetUserId: r.target_user_id });
  res.json({ ok: true });
}));

// ---------------- Announcements ----------------

const localeText = (max) => z.object({ uz: z.string().max(max), ru: z.string().max(max), en: z.string().max(max) });

router.get('/announcements', (_req, res) => {
  const rows = all('SELECT * FROM announcements ORDER BY created_at DESC LIMIT 50');
  res.json({ items: rows.map((a) => ({ id: a.id, title: safeJson(a.title), body: safeJson(a.body), active: !!a.is_active, createdAt: a.created_at })) });
});

router.post('/announcements', asyncRoute(async (req, res) => {
  const data = z.object({ title: localeText(120), body: localeText(1500), active: z.boolean().optional().default(true) }).parse(req.body);
  const r = run('INSERT INTO announcements(title, body, is_active, created_by, created_at) VALUES (?, ?, ?, ?, ?)', JSON.stringify(data.title), JSON.stringify(data.body), data.active ? 1 : 0, req.user.id, now());
  adminLog(req.user.id, 'announcement_create', 'announcement', r.lastInsertRowid, { title: data.title.en || data.title.uz });
  if (data.active) broadcast({ type: 'announcement:new' });
  res.status(201).json({ id: r.lastInsertRowid });
}));

router.patch('/announcements/:id', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const a = get('SELECT * FROM announcements WHERE id = ?', id);
  if (!a) err(404, 'ANNOUNCEMENT_NOT_FOUND');
  const data = z.object({ title: localeText(120).optional(), body: localeText(1500).optional(), active: z.boolean().optional() }).parse(req.body);
  if (data.title) run('UPDATE announcements SET title = ? WHERE id = ?', JSON.stringify(data.title), id);
  if (data.body) run('UPDATE announcements SET body = ? WHERE id = ?', JSON.stringify(data.body), id);
  if (data.active !== undefined) run('UPDATE announcements SET is_active = ? WHERE id = ?', data.active ? 1 : 0, id);
  adminLog(req.user.id, 'announcement_update', 'announcement', id, {});
  res.json({ ok: true });
}));

router.delete('/announcements/:id', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const a = get('SELECT id FROM announcements WHERE id = ?', id);
  if (!a) err(404, 'ANNOUNCEMENT_NOT_FOUND');
  run('DELETE FROM announcements WHERE id = ?', id);
  adminLog(req.user.id, 'announcement_delete', 'announcement', id, {});
  res.json({ ok: true });
}));

// ---------------- Settings ----------------

function settingsPayload() {
  return {
    initial_balance: Number(getSetting('initial_balance', DEFAULT_SETTINGS.initial_balance)),
    daily_bonus: Number(getSetting('daily_bonus', DEFAULT_SETTINGS.daily_bonus)),
    daily_bonus_streak_step: Number(getSetting('daily_bonus_streak_step', DEFAULT_SETTINGS.daily_bonus_streak_step)),
    daily_bonus_streak_max: Number(getSetting('daily_bonus_streak_max', DEFAULT_SETTINGS.daily_bonus_streak_max)),
    bot_multipliers: getJsonSetting('bot_multipliers', {}),
    market_fee_percent: Number(getSetting('market_fee_percent', '0')),
    bot_resale_markup: Number(getSetting('bot_resale_markup', '1.25')),
    min_listing_price_multiplier: Number(getSetting('min_listing_price_multiplier', '0.3')),
    max_listing_price_multiplier: Number(getSetting('max_listing_price_multiplier', '5')),
    languages: getJsonSetting('languages', ['uz', 'ru', 'en']),
    registration_open: getSetting('registration_open', '1') === '1',
    announcements_banner: getSetting('announcements_banner', '1') === '1',
  };
}

router.get('/settings', (_req, res) => {
  res.json({ settings: settingsPayload(), dailyMissions: [] });
});

router.patch('/settings', asyncRoute(async (req, res) => {
  const data = z.object({
    initial_balance: z.number().int().min(0).max(100000).optional(),
    daily_bonus: z.number().int().min(0).max(100000).optional(),
    daily_bonus_streak_step: z.number().int().min(0).max(10000).optional(),
    daily_bonus_streak_max: z.number().int().min(0).max(100000).optional(),
    bot_multipliers: z.record(z.enum(RARITIES), z.number().min(0.05).max(1)).optional(),
    market_fee_percent: z.number().min(0).max(50).optional(),
    bot_resale_markup: z.number().min(1).max(3).optional(),
    min_listing_price_multiplier: z.number().min(0.05).max(1).optional(),
    max_listing_price_multiplier: z.number().min(1).max(20).optional(),
    languages: z.array(z.enum(['uz', 'ru', 'en'])).min(1).optional(),
    registration_open: z.boolean().optional(),
    announcements_banner: z.boolean().optional(),
  }).parse(req.body);
  const changed = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    if (k === 'languages' && !v.includes('uz')) err(400, 'UZBEK_REQUIRED');
    const stored = typeof v === 'object' && v !== null ? JSON.stringify(v) : typeof v === 'boolean' ? (v ? '1' : '0') : String(v);
    setSetting(k, stored);
    changed[k] = v;
  }
  if (data.min_listing_price_multiplier !== undefined || data.max_listing_price_multiplier !== undefined) {
    const cur = settingsPayload();
    if (cur.max_listing_price_multiplier < cur.min_listing_price_multiplier) err(400, 'INVALID_PRICE_RANGE');
  }
  adminLog(req.user.id, 'settings_update', 'settings', null, changed);
  res.json({ settings: settingsPayload() });
}));

// ---------------- Logs ----------------

router.get('/logs', (req, res) => {
  const { page, limit, offset } = parsePagination(req.query, 30, 100);
  const total = get('SELECT COUNT(*) AS c FROM admin_logs').c;
  const rows = all(
    `SELECT al.*, u.username AS admin_username FROM admin_logs al JOIN users u ON u.id = al.admin_id ORDER BY al.created_at DESC LIMIT ? OFFSET ?`,
    limit, offset,
  );
  res.json({
    page, limit, total,
    items: rows.map((l) => ({ id: l.id, action: l.action, targetType: l.target_type, targetId: l.target_id, admin: l.admin_username, adminId: l.admin_id, details: safeJson(l.details), createdAt: l.created_at })),
  });
});

router.get('/security', (_req, res) => {
  const attempts = all('SELECT * FROM login_attempts ORDER BY created_at DESC LIMIT 150').map((a) => ({
    id: a.id, username: a.username, ip: a.ip, success: !!a.success, createdAt: a.created_at,
  }));
  const failed24h = get('SELECT COUNT(*) AS c FROM login_attempts WHERE success = 0 AND created_at >= ?', now() - DAY).c;
  const success24h = get('SELECT COUNT(*) AS c FROM login_attempts WHERE success = 1 AND created_at >= ?', now() - DAY).c;
  const recentAdminLogs = get('SELECT COUNT(*) AS c FROM admin_logs WHERE created_at >= ?', now() - DAY).c;
  const openReports = get("SELECT COUNT(*) AS c FROM reports WHERE status = 'open'").c;
  res.json({ attempts, failed24h, success24h, recentAdminLogs, openReports });
});

// ---------------- Catalog manager: assets, import, export, health ----------------

// Image URLs are either local uploads (/uploads/...) or external https links. Other schemes (javascript:, data:) are rejected.
const assetUrlSchema = (kind = 'image') => z.string().trim().max(600).refine((v) => {
  if (v === '') return true;
  if (v.startsWith('/uploads/')) return !v.includes('..') && /^\/uploads\/[A-Za-z0-9._\/-]+$/.test(v);
  try {
    const u = new URL(v);
    return u.protocol === 'https:';
  } catch { return false; }
}, { message: 'INVALID_ASSET_URL' });
const modelUrlSchema = z.string().trim().max(600).refine((v) => v === '' || (/^\/uploads\/[A-Za-z0-9._\/-]+$/.test(v) && !v.includes('..')), { message: 'INVALID_MODEL_URL' });

const CATALOG_CATEGORIES = CATEGORIES;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function normalizeCatalogEntry(raw) {
  const issues = [];
  if (!raw || typeof raw !== 'object') return { issues: ['not_an_object'] };
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : '';
  if (name.length < 2) issues.push('name');
  const category = String(raw.category || '').toLowerCase();
  if (!CATALOG_CATEGORIES.includes(category)) issues.push('category');
  const rarity = String(raw.rarity || '').toLowerCase();
  if (!RARITIES.includes(rarity)) issues.push('rarity');
  const baseValue = Number(raw.baseValue);
  if (!Number.isInteger(baseValue) || baseValue < 1 || baseValue > 1_000_000) issues.push('baseValue');
  const quality = typeof raw.quality === 'string' && raw.quality.trim() ? raw.quality.trim().slice(0, 30) : 'Factory New';
  const collection = typeof raw.collection === 'string' && raw.collection.trim() ? raw.collection.trim().slice(0, 40) : 'Imported';
  const description = typeof raw.description === 'string' ? raw.description.trim().slice(0, 300) : '';
  let color = typeof raw.color === 'string' && HEX_COLOR.test(raw.color) ? raw.color : (RARITY_INFO[rarity]?.color || '#b0c3d9');
  // Accept image / imageUrl for convenience.
  const imageRaw = raw.imageUrl ?? raw.image ?? null;
  let imageUrl = null;
  let imageIssue = null;
  if (imageRaw !== null && imageRaw !== undefined && imageRaw !== '') {
    const ok = assetUrlSchema('image').safeParse(String(imageRaw));
    if (ok.success) imageUrl = String(imageRaw).trim(); else imageIssue = String(imageRaw).slice(0, 120);
  }
  let modelUrl = null;
  if (raw.modelUrl) {
    const ok = modelUrlSchema.safeParse(String(raw.modelUrl));
    if (ok.success) modelUrl = String(raw.modelUrl).trim();
  }
  if (issues.length) return { issues };
  return { issues: [], value: { name, category, rarity, quality, collection, description, baseValue, color, imageUrl, modelUrl, imageIssue } };
}

// Validates the payload and writes new items. dryRun = true returns the report only.
router.post('/catalog/import', asyncRoute(async (req, res) => {
  const body = z.object({
    items: z.array(z.unknown()).min(1).max(2000),
    updateExisting: z.boolean().optional().default(false),
    dryRun: z.boolean().optional().default(false),
  }).parse(req.body);
  const report = { total: body.items.length, created: 0, updated: 0, skippedDuplicates: [], invalid: [], invalidImages: [], dryRun: body.dryRun };
  const seen = new Set();
  const valid = [];
  body.items.forEach((raw, index) => {
    const n = normalizeCatalogEntry(raw);
    const label = (raw && typeof raw === 'object' && raw.name) ? String(raw.name).slice(0, 60) : `#${index + 1}`;
    if (n.issues.length) { report.invalid.push({ index, name: label, issues: n.issues }); return; }
    if (n.value.imageIssue) report.invalidImages.push({ index, name: n.value.name, imageUrl: n.value.imageIssue });
    const key = `${n.value.name.toLowerCase()}|${n.value.quality.toLowerCase()}`;
    if (seen.has(key)) { report.skippedDuplicates.push({ index, name: n.value.name, reason: 'duplicate_in_file' }); return; }
    seen.add(key);
    valid.push(n.value);
  });
  if (body.dryRun) {
    report.wouldCreate = valid.length;
    return res.json({ report });
  }
  tx(() => {
    for (const v of valid) {
      const existing = get('SELECT id, image_url, model_url FROM items WHERE name = ? COLLATE NOCASE AND quality = ? COLLATE NOCASE', v.name, v.quality);
      if (existing) {
        if (!body.updateExisting) { report.skippedDuplicates.push({ name: v.name, reason: 'already_exists' }); continue; }
        run('UPDATE items SET category = ?, rarity = ?, collection = ?, description = ?, base_value = ?, color = ?, image_url = ?, model_url = ?, is_active = 1 WHERE id = ?',
          v.category, v.rarity, v.collection, v.description, v.baseValue, v.color, v.imageUrl ?? existing.image_url ?? null, v.modelUrl ?? existing.model_url ?? null, existing.id);
        report.updated += 1;
      } else {
        run('INSERT INTO items(name, category, rarity, quality, collection, description, base_value, color, accent, pattern, image_url, model_url, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
          v.name, v.category, v.rarity, v.quality, v.collection, v.description, v.baseValue, v.color, RARITY_INFO[v.rarity].color, Math.floor(Math.random() * 1000), v.imageUrl, v.modelUrl, now());
        report.created += 1;
      }
    }
  });
  adminLog(req.user.id, 'catalog_import', 'catalog', null, { total: report.total, created: report.created, updated: report.updated, duplicates: report.skippedDuplicates.length, invalid: report.invalid.length, invalidImages: report.invalidImages.length });
  res.json({ report, health: catalogHealth() });
}));

// Exports the whole catalog as JSON (same format the importer accepts).
router.get('/catalog/export', (_req, res) => {
  const rows = all('SELECT * FROM items ORDER BY id ASC');
  res.setHeader('Content-Disposition', 'attachment; filename="mirsa-catalog.json"');
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    format: 'mirsa-catalog', version: 1, exportedAt: new Date(now()).toISOString(),
    items: rows.map((r) => ({ name: r.name, category: r.category, rarity: r.rarity, quality: r.quality, collection: r.collection, description: r.description, baseValue: r.base_value, color: r.color, imageUrl: r.image_url || null, modelUrl: r.model_url || null, active: !!r.is_active })),
  });
});

function catalogHealth() {
  const rows = all('SELECT * FROM items');
  const total = rows.length;
  const withImage = rows.filter((r) => r.image_url).length;
  const withModel = rows.filter((r) => r.model_url).length;
  const inactive = rows.filter((r) => !r.is_active).length;
  const byCategory = {};
  const byRarity = {};
  const dupMap = new Map();
  const brokenLocalImages = [];
  for (const r of rows) {
    byCategory[r.category] = byCategory[r.category] || { total: 0, withImage: 0 };
    byCategory[r.category].total += 1;
    if (r.image_url) byCategory[r.category].withImage += 1;
    byRarity[r.rarity] = (byRarity[r.rarity] || 0) + 1;
    const key = `${r.name.toLowerCase()}|${r.quality.toLowerCase()}`;
    dupMap.set(key, (dupMap.get(key) || 0) + 1);
    if (r.image_url && r.image_url.startsWith('/uploads/')) {
      const abs = path.join(UPLOADS_DIR, r.image_url.replace(/^\/uploads\//, ''));
      if (!abs.startsWith(UPLOADS_DIR) || !fs.existsSync(abs)) brokenLocalImages.push({ id: r.id, name: r.name, imageUrl: r.image_url });
    }
  }
  const duplicates = [];
  for (const [key, count] of dupMap) if (count > 1) { const [name, quality] = key.split('|'); duplicates.push({ name, quality, count }); }
  return {
    total, withImage, missingImage: total - withImage, withModel, inactive, byCategory, byRarity, duplicates, brokenLocalImages,
    externalImages: rows.filter((r) => r.image_url && r.image_url.startsWith('https://')).length,
  };
}

router.get('/catalog/health', (_req, res) => {
  res.json(catalogHealth());
});

// Uploads an item image. The body is the raw image (image/png, image/jpeg or image/webp), max 2 MB.
const IMAGE_TYPES = {
  'image/png': { ext: 'png', magic: (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  'image/jpeg': { ext: 'jpg', magic: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/webp': { ext: 'webp', magic: (b) => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
};

// Removes local upload files of an item, except the file referenced by keepUrl.
function cleanupItemUploads(id, keepUrl = null) {
  const dir = path.join(UPLOADS_DIR, 'items');
  let files = [];
  try { files = fs.readdirSync(dir); } catch { return; }
  const keep = keepUrl && keepUrl.startsWith('/uploads/items/') ? path.basename(keepUrl) : null;
  for (const f of files) {
    if (f.startsWith(`item-${id}-`) && f !== keep) { try { fs.unlinkSync(path.join(dir, f)); } catch { /* ignore */ } }
  }
}

router.post('/items/:id/image', express.raw({ type: Object.keys(IMAGE_TYPES), limit: '2mb' }), asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const it = get('SELECT * FROM items WHERE id = ?', id);
  if (!it) err(404, 'ITEM_NOT_FOUND');
  const type = IMAGE_TYPES[req.headers['content-type']];
  const buf = req.body;
  if (!type || !Buffer.isBuffer(buf) || !type.magic(buf)) err(400, 'INVALID_IMAGE');
  const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10);
  const filename = `item-${id}-${hash}.${type.ext}`;
  const dir = path.join(UPLOADS_DIR, 'items');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, filename), buf);
  const imageUrl = `/uploads/items/${filename}`;
  run('UPDATE items SET image_url = ? WHERE id = ?', imageUrl, id);
  cleanupItemUploads(id, imageUrl);
  adminLog(req.user.id, 'item_image_upload', 'item', id, { imageUrl, bytes: buf.length, contentType: req.headers['content-type'] });
  res.json({ ok: true, imageUrl, bytes: buf.length });
}));

router.delete('/items/:id/image', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const it = get('SELECT * FROM items WHERE id = ?', id);
  if (!it) err(404, 'ITEM_NOT_FOUND');
  run('UPDATE items SET image_url = NULL WHERE id = ?', id);
  cleanupItemUploads(id, null);
  adminLog(req.user.id, 'item_image_remove', 'item', id, { imageUrl: it.image_url });
  res.json({ ok: true });
}));

// Bot stock overview for admins.
router.get('/bot-stock', (_req, res) => {
  const rows = all(
    `SELECT bs.*, it.name, it.rarity, it.base_value, u.username AS source_username
     FROM bot_stock bs JOIN items it ON it.id = bs.item_id LEFT JOIN users u ON u.id = bs.source_user_id
     ORDER BY bs.created_at DESC LIMIT 100`,
  );
  const cfg = { multipliers: getJsonSetting('bot_multipliers', {}) };
  res.json({
    items: rows.map((r) => ({
      id: r.id, itemName: r.name, rarity: r.rarity, baseValue: r.base_value, offerPrice: r.offer_price, salePrice: r.sale_price,
      sold: !!r.sold, source: r.source_username || null, createdAt: r.created_at, soldAt: r.sold_at,
      suggestedOffer: botOfferFor({ base_value: r.base_value, rarity: r.rarity }, { multipliers: cfg.multipliers, markup: 1.25 }),
    })),
  });
});

export default router;
