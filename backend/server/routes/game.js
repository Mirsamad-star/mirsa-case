import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { get, all, run, tx, getSetting, getJsonSetting } from '../db.js';
import { requireAuth, optionalAuth } from '../auth.js';
import {
  err, now, asyncRoute, changeBalance, notify, addXp, unlockAchievement, progressMission,
  parsePagination, mapInventoryRows, likePattern, itemAssets,
} from '../core.js';
import { CATEGORIES, RARITIES, RARITY_INFO } from '../constants.js';
import { broadcast } from '../realtime.js';
import { rateLimit } from '../ratelimit.js';

const router = Router();

const RARITY_ORDER_SQL = `CASE it.rarity ${RARITIES.map((r, i) => `WHEN '${r}' THEN ${i + 1}`).join(' ')} ELSE 0 END`;

function itemShape(row) {
  return {
    id: row.item_id ?? row.id,
    name: row.name,
    category: row.category,
    rarity: row.rarity,
    quality: row.quality,
    collection: row.collection,
    description: row.description,
    baseValue: row.base_value,
    color: row.color,
    accent: row.accent,
    pattern: row.pattern,
    imageUrl: row.image_url ?? null,
    modelUrl: row.model_url ?? null,
  };
}

// ---------------- Cases ----------------

function caseShape(row) {
  return {
    id: row.id,
    slug: row.slug,
    price: row.price,
    sortOrder: row.sort_order,
    baseColor: row.base_color,
    glowColor: row.glow_color,
    bgFrom: row.bg_from,
    bgTo: row.bg_to,
    animation: row.animation,
    active: !!row.is_active,
  };
}

router.get('/cases', (_req, res) => {
  const cases = all('SELECT * FROM cases WHERE is_active = 1 ORDER BY sort_order ASC, price ASC');
  const items = cases.map((c) => {
    const poolCount = get('SELECT COUNT(*) AS c FROM case_pool WHERE case_id = ?', c.id).c;
    const highlights = all(
      `SELECT it.id, it.name, it.rarity, it.category, it.color, it.accent, it.image_url, it.model_url, it.base_value
       FROM case_pool cp JOIN items it ON it.id = cp.item_id WHERE cp.case_id = ? AND it.is_active = 1
       ORDER BY it.base_value DESC LIMIT 5`,
      c.id,
    ).map((it) => ({ id: it.id, name: it.name, rarity: it.rarity, category: it.category, color: it.color, accent: it.accent, baseValue: it.base_value, imageUrl: it.image_url ?? null, modelUrl: it.model_url ?? null }));
    return { ...caseShape(c), poolCount, highlights };
  });
  res.json({ items });
});

router.get('/cases/:slug', (req, res) => {
  const c = get('SELECT * FROM cases WHERE slug = ? AND is_active = 1', req.params.slug);
  if (!c) err(404, 'CASE_NOT_FOUND');
  const rows = all(
    `SELECT cp.weight, it.* FROM case_pool cp JOIN items it ON it.id = cp.item_id
     WHERE cp.case_id = ? AND it.is_active = 1 ORDER BY cp.weight DESC, it.base_value DESC`,
    c.id,
  );
  const total = rows.reduce((s, r) => s + r.weight, 0) || 1;
  const byRarity = new Map();
  for (const r of rows) byRarity.set(r.rarity, (byRarity.get(r.rarity) || 0) + r.weight);
  const pool = rows.map((r) => ({
    ...itemShape(r),
    weight: r.weight,
    probability: r.weight / total,
  }));
  res.json({
    case: caseShape(c),
    pool,
    totalWeight: total,
    raritySummary: RARITIES.filter((r) => byRarity.has(r)).map((r) => ({
      rarity: r, probability: byRarity.get(r) / total, color: RARITY_INFO[r].color,
      count: rows.filter((x) => x.rarity === r).length,
    })),
  });
});

const openLimiter = rateLimit({ windowMs: 10000, max: 20, keyFn: (req) => `open:${req.user?.id}`, message: 'TOO_MANY_OPENINGS' });

router.post('/cases/:slug/open', requireAuth, openLimiter, asyncRoute(async (req, res) => {
  const result = tx(() => {
    const c = get('SELECT * FROM cases WHERE slug = ? AND is_active = 1', req.params.slug);
    if (!c) err(404, 'CASE_NOT_FOUND');
    const pool = all(
      `SELECT cp.item_id, cp.weight, it.rarity, it.base_value FROM case_pool cp JOIN items it ON it.id = cp.item_id
       WHERE cp.case_id = ? AND it.is_active = 1`,
      c.id,
    );
    if (pool.length === 0) err(500, 'CASE_EMPTY');
    const totalWeight = pool.reduce((s, p) => s + p.weight, 0);

    // Server-side secure randomness. The client never chooses the reward.
    const roll = crypto.randomInt(0, totalWeight);
    let acc = 0;
    let picked = pool[pool.length - 1];
    for (const p of pool) {
      acc += p.weight;
      if (roll < acc) { picked = p; break; }
    }

    const ts = now();
    const balance = changeBalance(req.user.id, -c.price, 'case_open', `case:${c.slug}`, { caseId: c.id, caseSlug: c.slug });
    const inv = run(
      "INSERT INTO inventory(user_id, item_id, acquired_from, ref, created_at) VALUES (?, ?, 'case', ?, ?)",
      req.user.id, picked.item_id, `case:${c.slug}`, ts,
    );
    const opening = run(
      'INSERT INTO case_openings(user_id, case_id, item_id, inventory_id, price, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      req.user.id, c.id, picked.item_id, inv.lastInsertRowid, c.price, ts,
    );
    const item = get('SELECT * FROM items WHERE id = ?', picked.item_id);
    const xpGained = Math.max(5, Math.round(c.price / 25));
    addXp(req.user.id, xpGained);
    progressMission(req.user.id, 'open_cases');
    unlockAchievement(req.user.id, 'first_case');
    unlockAchievement(req.user.id, 'first_item');
    const openedCount = get('SELECT COUNT(*) AS c FROM case_openings WHERE user_id = ?', req.user.id).c;
    if (openedCount >= 10) unlockAchievement(req.user.id, 'ten_cases');
    if (openedCount >= 100) unlockAchievement(req.user.id, 'hundred_cases');
    if (item.rarity === 'covert') unlockAchievement(req.user.id, 'covert_pull');
    if (item.rarity === 'special') {
      unlockAchievement(req.user.id, 'special_pull');
      notify(req.user.id, 'rare_pull', { itemName: item.name, rarity: item.rarity, value: item.base_value });
      broadcast({ type: 'global:drop', drop: { username: req.user.username, itemName: item.name, rarity: item.rarity, value: item.base_value } });
    }
    if (item.rarity === 'covert') {
      broadcast({ type: 'global:drop', drop: { username: req.user.username, itemName: item.name, rarity: item.rarity, value: item.base_value } });
    }
    return {
      openingId: opening.lastInsertRowid,
      inventoryId: inv.lastInsertRowid,
      item: itemShape(item),
      case: { slug: c.slug, price: c.price, animation: c.animation },
      balance,
      xpGained,
      roll,
      totalWeight,
    };
  });
  res.json(result);
}));

router.get('/cases/openings/mine', requireAuth, (req, res) => {
  const { limit, offset } = parsePagination(req.query, 12, 50);
  const total = get('SELECT COUNT(*) AS c FROM case_openings WHERE user_id = ?', req.user.id).c;
  const rows = all(
    `SELECT o.id, o.price, o.created_at, it.id AS item_id, it.name, it.category, it.rarity, it.quality, it.collection,
            it.description, it.base_value, it.color, it.accent, it.pattern, it.image_url, it.model_url, c.slug AS case_slug, c.glow_color
     FROM case_openings o JOIN items it ON it.id = o.item_id JOIN cases c ON c.id = o.case_id
     WHERE o.user_id = ? ORDER BY o.created_at DESC, o.id DESC LIMIT ? OFFSET ?`,
    req.user.id, limit, offset,
  );
  res.json({
    total, limit,
    items: rows.map((r) => ({
      id: r.id, price: r.price, createdAt: r.created_at, caseSlug: r.case_slug, glowColor: r.glow_color, item: itemShape(r),
    })),
  });
});

// ---------------- Public item catalogue ----------------

router.get('/items', optionalAuth, (req, res) => {
  const { page, limit, offset } = parsePagination(req.query, 24, 60);
  const where = ['it.is_active = 1'];
  const params = [];
  if (req.query.q) { where.push("it.name LIKE ? ESCAPE '\\'"); params.push(likePattern(String(req.query.q).trim().slice(0, 40))); }
  if (req.query.category && CATEGORIES.includes(String(req.query.category))) { where.push('it.category = ?'); params.push(String(req.query.category)); }
  if (req.query.rarity && RARITIES.includes(String(req.query.rarity))) { where.push('it.rarity = ?'); params.push(String(req.query.rarity)); }
  const sortMap = {
    value_desc: 'it.base_value DESC', value_asc: 'it.base_value ASC', rarity_desc: `${RARITY_ORDER_SQL} DESC, it.base_value DESC`,
    name_asc: 'it.name ASC', newest: 'it.id DESC',
  };
  const order = sortMap[String(req.query.sort || 'rarity_desc')] || sortMap.rarity_desc;
  const total = get(`SELECT COUNT(*) AS c FROM items it WHERE ${where.join(' AND ')}`, ...params).c;
  const rows = all(`SELECT it.* FROM items it WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, limit, offset);
  res.json({ page, limit, total, items: rows.map(itemShape) });
});

router.get('/items/:id', optionalAuth, (req, res) => {
  const id = Number(req.params.id);
  const it = get('SELECT * FROM items WHERE id = ?', id);
  if (!it) err(404, 'ITEM_NOT_FOUND');
  const multipliers = getJsonSetting('bot_multipliers', {});
  const mult = Number(multipliers[it.rarity] ?? RARITY_INFO[it.rarity].bot);
  const owners = get('SELECT COUNT(*) AS c FROM inventory WHERE item_id = ?', id).c;
  const listings = get("SELECT COUNT(*) AS c, MIN(price) AS min_price FROM listings WHERE item_id = ? AND status = 'active'", id);
  const history = all('SELECT price, source, created_at FROM item_price_history WHERE item_id = ? ORDER BY created_at DESC LIMIT 20', id);
  const avgSale = get('SELECT AVG(price) AS a FROM item_price_history WHERE item_id = ?', id)?.a || null;
  const owned = req.user ? get('SELECT id FROM inventory WHERE user_id = ? AND item_id = ? LIMIT 1', req.user.id, id) : null;
  res.json({
    item: itemShape(it),
    active: !!it.is_active,
    stats: {
      owners,
      listings: listings.c,
      minListingPrice: listings.min_price || null,
      avgSalePrice: avgSale ? Math.round(avgSale) : null,
      botOffer: Math.round(it.base_value * mult),
      botMultiplier: mult,
    },
    priceHistory: history.map((h) => ({ price: h.price, source: h.source, createdAt: h.created_at })),
    ownedInventoryId: owned?.id || null,
  });
});

// ---------------- Inventory ----------------

router.get('/inventory', requireAuth, (req, res) => {
  const { page, limit, offset } = parsePagination(req.query, 24, 100);
  const where = ['i.user_id = ?'];
  const params = [req.user.id];
  const q = String(req.query.q || '').trim().slice(0, 40);
  if (q) { where.push("it.name LIKE ? ESCAPE '\\'"); params.push(likePattern(q)); }
  if (req.query.category && CATEGORIES.includes(String(req.query.category))) { where.push('it.category = ?'); params.push(String(req.query.category)); }
  if (req.query.rarity && RARITIES.includes(String(req.query.rarity))) { where.push('it.rarity = ?'); params.push(String(req.query.rarity)); }
  if (req.query.favorite === '1') where.push('i.favorite = 1');
  const sortMap = {
    newest: 'i.created_at DESC, i.id DESC', oldest: 'i.created_at ASC, i.id ASC',
    rarity_desc: `${RARITY_ORDER_SQL} DESC, it.base_value DESC`, rarity_asc: `${RARITY_ORDER_SQL} ASC, it.base_value ASC`,
    value_desc: 'it.base_value DESC', value_asc: 'it.base_value ASC', name_asc: 'it.name ASC',
  };
  const order = sortMap[String(req.query.sort || 'newest')] || sortMap.newest;
  const total = get(`SELECT COUNT(*) AS c FROM inventory i JOIN items it ON it.id = i.item_id WHERE ${where.join(' AND ')}`, ...params).c;
  const rows = all(
    `SELECT i.*, it.name, it.category, it.rarity, it.quality, it.collection, it.description, it.base_value, it.color, it.accent, it.pattern, it.image_url, it.model_url
     FROM inventory i JOIN items it ON it.id = i.item_id WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`,
    ...params, limit, offset,
  );
  const summary = get(
    'SELECT COUNT(*) AS count, COALESCE(SUM(it.base_value), 0) AS value FROM inventory i JOIN items it ON it.id = i.item_id WHERE i.user_id = ?',
    req.user.id,
  );
  res.json({ page, limit, total, items: mapInventoryRows(rows), summary: { count: summary.count, value: summary.value } });
});

function inventoryHistory(inv) {
  const events = [];
  events.push({ type: 'acquired', at: inv.created_at, source: inv.acquired_from, ref: inv.ref });
  const opening = get('SELECT price, created_at, case_id FROM case_openings WHERE inventory_id = ?', inv.id);
  if (opening) {
    const c = get('SELECT slug FROM cases WHERE id = ?', opening.case_id);
    events.push({ type: 'case_open', at: opening.created_at, caseSlug: c?.slug, price: opening.price });
  }
  const listings = all('SELECT id, price, status, created_at, sold_at FROM listings WHERE inventory_id = ?', inv.id);
  for (const l of listings) {
    events.push({ type: 'listed', at: l.created_at, price: l.price });
    if (l.status === 'sold') events.push({ type: 'sold_market', at: l.sold_at, price: l.price });
    if (l.status === 'cancelled') events.push({ type: 'listing_cancelled', at: l.sold_at || l.created_at, price: l.price });
  }
  const tradeEvents = all(
    `SELECT t.id, t.status, t.completed_at, t.created_at, t.updated_at FROM trade_items ti JOIN trades t ON t.id = ti.trade_id WHERE ti.inventory_id = ?`,
    inv.id,
  );
  for (const t of tradeEvents) {
    if (t.status === 'completed') events.push({ type: 'traded', at: t.completed_at || t.updated_at, tradeId: t.id });
  }
  const botSale = get("SELECT created_at, amount, meta FROM transactions WHERE type = 'bot_sale' AND ref = ?", `inventory:${inv.id}`);
  if (botSale) events.push({ type: 'sold_bot', at: botSale.created_at, price: botSale.amount });
  return events.sort((a, b) => (b.at || 0) - (a.at || 0));
}

router.get('/inventory/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const inv = get('SELECT * FROM inventory WHERE id = ? AND user_id = ?', id, req.user.id);
  if (!inv) err(404, 'INVENTORY_NOT_FOUND');
  const row = get(
    `SELECT i.*, it.name, it.category, it.rarity, it.quality, it.collection, it.description, it.base_value, it.color, it.accent, it.pattern, it.image_url, it.model_url
     FROM inventory i JOIN items it ON it.id = i.item_id WHERE i.id = ?`,
    id,
  );
  const multipliers = getJsonSetting('bot_multipliers', {});
  const mult = Number(multipliers[row.rarity] ?? RARITY_INFO[row.rarity].bot);
  const activeListing = get("SELECT id, price, created_at FROM listings WHERE inventory_id = ? AND status = 'active'", id);
  const activeTrade = get(
    `SELECT t.id, t.status FROM trade_items ti JOIN trades t ON t.id = ti.trade_id WHERE ti.inventory_id = ? AND t.status IN ('pending','open') LIMIT 1`,
    id,
  );
  res.json({
    record: mapInventoryRows([row])[0],
    botOffer: Math.round(row.base_value * mult),
    activeListing: activeListing ? { id: activeListing.id, price: activeListing.price, createdAt: activeListing.created_at } : null,
    activeTrade: activeTrade ? { id: activeTrade.id, status: activeTrade.status } : null,
    history: inventoryHistory(row),
  });
});

router.post('/inventory/:id/favorite', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const inv = get('SELECT id, favorite FROM inventory WHERE id = ? AND user_id = ?', id, req.user.id);
  if (!inv) err(404, 'INVENTORY_NOT_FOUND');
  const next = inv.favorite ? 0 : 1;
  run('UPDATE inventory SET favorite = ? WHERE id = ? AND user_id = ?', next, id, req.user.id);
  res.json({ favorite: !!next });
});

export default router;
