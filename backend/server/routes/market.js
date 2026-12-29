import { Router } from 'express';
import { z } from 'zod';
import { get, all, run, tx, getSetting, getJsonSetting } from '../db.js';
import { requireAuth, optionalAuth } from '../auth.js';
import {
  err, now, asyncRoute, changeBalance, notify, addXp, unlockAchievement, progressMission,
  parsePagination, listingWithItem, isBlockedBetween, likePattern, itemAssets,
} from '../core.js';
import { CATEGORIES, RARITIES, RARITY_INFO } from '../constants.js';
import { broadcast, pushToUser } from '../realtime.js';
import { rateLimit } from '../ratelimit.js';

const router = Router();

// eslint-disable-next-line no-unused-vars
const RARITY_ORDER_SQL = `CASE it.rarity ${RARITIES.map((r, i) => `WHEN '${r}' THEN ${i + 1}`).join(' ')} ELSE 0 END`;

const LISTING_SELECT = `
  SELECT l.*, it.name, it.category, it.rarity, it.quality, it.collection, it.description, it.base_value,
         it.color, it.accent, it.pattern, it.image_url, it.model_url,
         u.username AS seller_username, u.avatar AS seller_avatar, u.avatar_bg AS seller_avatar_bg, u.level AS seller_level
  FROM listings l
  JOIN items it ON it.id = l.item_id
  JOIN users u ON u.id = l.seller_id`;

// ---------------- Marketplace ----------------

router.get('/market/listings', optionalAuth, (req, res) => {
  const { page, limit, offset } = parsePagination(req.query, 24, 60);
  const where = ["l.status = 'active'", 'u.is_suspended = 0'];
  const params = [];
  const q = String(req.query.q || '').trim().slice(0, 40);
  if (q) { where.push("it.name LIKE ? ESCAPE '\\'"); params.push(likePattern(q)); }
  if (req.query.category && CATEGORIES.includes(String(req.query.category))) { where.push('it.category = ?'); params.push(String(req.query.category)); }
  if (req.query.rarity && RARITIES.includes(String(req.query.rarity))) { where.push('it.rarity = ?'); params.push(String(req.query.rarity)); }
  if (req.query.sellerId) { where.push('l.seller_id = ?'); params.push(Number(req.query.sellerId)); }
  const sortMap = {
    newest: 'l.created_at DESC, l.id DESC',
    price_asc: 'l.price ASC, l.id DESC',
    price_desc: 'l.price DESC, l.id DESC',
    value_desc: `${RARITY_ORDER_SQL} DESC, l.price DESC`,
  };
  const order = sortMap[String(req.query.sort || 'newest')] || sortMap.newest;
  const total = get(`SELECT COUNT(*) AS c FROM listings l JOIN items it ON it.id = l.item_id JOIN users u ON u.id = l.seller_id WHERE ${where.join(' AND ')}`, ...params).c;
  const rows = all(`${LISTING_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, limit, offset);
  res.json({ page, limit, total, items: rows.map((r) => listingWithItem(r, req.user?.id)) });
});

router.post('/market/list', requireAuth, rateLimit({ windowMs: 60000, max: 20, keyFn: (req) => `list:${req.user.id}` }), asyncRoute(async (req, res) => {
  const { inventoryId, price } = z.object({ inventoryId: z.number().int().positive(), price: z.number().int().min(1).max(1_000_000) }).parse(req.body);
  const out = tx(() => {
    const inv = get(
      `SELECT i.*, it.name, it.base_value, u.is_suspended AS seller_suspended FROM inventory i
       JOIN items it ON it.id = i.item_id JOIN users u ON u.id = i.user_id WHERE i.id = ?`,
      inventoryId,
    );
    if (!inv || inv.user_id !== req.user.id) err(404, 'INVENTORY_NOT_FOUND');
    if (inv.is_locked) err(409, 'ITEM_LOCKED');
    if (inv.is_listed) err(409, 'ITEM_ALREADY_LISTED');
    const minMult = Number(getSetting('min_listing_price_multiplier', '0.3'));
    const maxMult = Number(getSetting('max_listing_price_multiplier', '5'));
    const minPrice = Math.max(5, Math.round(inv.base_value * minMult));
    const maxPrice = Math.max(minPrice, Math.round(inv.base_value * maxMult));
    if (price < minPrice || price > maxPrice) err(400, 'PRICE_OUT_OF_RANGE', { min: minPrice, max: maxPrice });
    const activeCount = get("SELECT COUNT(*) AS c FROM listings WHERE seller_id = ? AND status = 'active'", req.user.id).c;
    if (activeCount >= 50) err(400, 'TOO_MANY_LISTINGS');

    const upd = run('UPDATE inventory SET is_listed = 1 WHERE id = ? AND user_id = ? AND is_locked = 0 AND is_listed = 0', inventoryId, req.user.id);
    if (upd.changes !== 1) err(409, 'ITEM_NOT_AVAILABLE');
    const ts = now();
    const listing = run("INSERT INTO listings(inventory_id, seller_id, item_id, price, status, created_at) VALUES (?, ?, ?, ?, 'active', ?)", inventoryId, req.user.id, inv.item_id, price, ts);
    const row = get(`${LISTING_SELECT} WHERE l.id = ?`, listing.lastInsertRowid);
    return { listing: listingWithItem(row, req.user.id), listingId: listing.lastInsertRowid };
  });
  broadcast({ type: 'market:new', listing: out.listing });
  res.status(201).json(out);
}));

router.delete('/market/listings/:id', requireAuth, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  tx(() => {
    const l = get('SELECT * FROM listings WHERE id = ?', id);
    if (!l) err(404, 'LISTING_NOT_FOUND');
    if (l.seller_id !== req.user.id) err(403, 'FORBIDDEN');
    if (l.status !== 'active') err(409, 'LISTING_NOT_ACTIVE');
    const ts = now();
    const upd = run("UPDATE listings SET status = 'cancelled', sold_at = ? WHERE id = ? AND status = 'active'", ts, id);
    if (upd.changes !== 1) err(409, 'LISTING_NOT_ACTIVE');
    run('UPDATE inventory SET is_listed = 0 WHERE id = ? AND user_id = ? AND is_listed = 1', l.inventory_id, req.user.id);
  });
  broadcast({ type: 'market:removed', listingId: id });
  res.json({ ok: true });
}));

router.post('/market/listings/:id/buy', requireAuth, rateLimit({ windowMs: 60000, max: 30, keyFn: (req) => `buy:${req.user.id}` }), asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const out = tx(() => {
    const l = get(`${LISTING_SELECT} WHERE l.id = ?`, id);
    if (!l) err(404, 'LISTING_NOT_FOUND');
    if (l.status !== 'active') err(409, 'LISTING_NOT_AVAILABLE');
    if (l.seller_id === req.user.id) err(400, 'CANNOT_BUY_OWN');
    if (l.seller_suspended) err(409, 'LISTING_NOT_AVAILABLE');
    if (isBlockedBetween(req.user.id, l.seller_id)) err(403, 'USER_BLOCKED');
    const ts = now();

    // Charge buyer (fails atomically when credits are insufficient).
    const balance = changeBalance(req.user.id, -l.price, 'market_purchase', `listing:${id}`, { listingId: id, itemId: l.item_id, itemName: l.name, sellerId: l.seller_id });

    const updListing = run("UPDATE listings SET status = 'sold', buyer_id = ?, sold_at = ? WHERE id = ? AND status = 'active'", req.user.id, ts, id);
    if (updListing.changes !== 1) err(409, 'LISTING_NOT_AVAILABLE');

    // Ownership transfer is conditional on the seller still owning the listed item.
    const updInv = run(
      "UPDATE inventory SET user_id = ?, acquired_from = 'market', ref = ?, is_listed = 0, is_locked = 0, favorite = 0, created_at = ? WHERE id = ? AND user_id = ? AND is_listed = 1 AND is_locked = 0",
      req.user.id, `listing:${id}`, ts, l.inventory_id, l.seller_id,
    );
    if (updInv.changes !== 1) err(409, 'OWNERSHIP_MISMATCH');

    const feePct = Math.max(0, Math.min(50, Number(getSetting('market_fee_percent', '0')) || 0));
    const fee = Math.round((l.price * feePct) / 100);
    const net = l.price - fee;
    changeBalance(l.seller_id, net, 'market_sale', `listing:${id}`, { listingId: id, itemId: l.item_id, itemName: l.name, buyerId: req.user.id, fee });

    run('INSERT INTO item_price_history(item_id, price, source, created_at) VALUES (?, ?, ?, ?)', l.item_id, l.price, 'market', ts);

    notify(l.seller_id, 'market_sold', { itemName: l.name, amount: net, actor: req.user.username, listingId: id });
    notify(req.user.id, 'market_bought', { itemName: l.name, amount: l.price, seller: l.seller_username, listingId: id });
    addXp(req.user.id, 15);
    addXp(l.seller_id, 10);
    unlockAchievement(req.user.id, 'first_purchase');
    unlockAchievement(l.seller_id, 'market_seller');
    progressMission(req.user.id, 'use_market');
    pushToUser(l.seller_id, { type: 'market:sold', listingId: id, itemName: l.name, amount: net, buyerId: req.user.id });
    return { balance, listingId: id, inventoryId: l.inventory_id, itemName: l.name, price: l.price };
  });
  broadcast({ type: 'market:removed', listingId: id });
  res.json(out);
}));

router.get('/market/mine', requireAuth, (req, res) => {
  const active = all(`${LISTING_SELECT} WHERE l.seller_id = ? AND l.status = 'active' ORDER BY l.created_at DESC LIMIT 60`, req.user.id);
  const history = all(
    `SELECT l.*, it.name, it.category, it.rarity, it.quality, it.collection, it.description, it.base_value, it.color, it.accent, it.pattern, it.image_url, it.model_url,
            u.username AS seller_username, u.avatar AS seller_avatar, u.avatar_bg AS seller_avatar_bg, u.level AS seller_level,
            b.username AS buyer_username
     FROM listings l JOIN items it ON it.id = l.item_id JOIN users u ON u.id = l.seller_id LEFT JOIN users b ON b.id = l.buyer_id
     WHERE l.seller_id = ? AND l.status <> 'active' ORDER BY l.sold_at DESC LIMIT 30`,
    req.user.id,
  );
  const purchases = all(
    "SELECT * FROM transactions WHERE user_id = ? AND type IN ('market_purchase','bot_purchase') ORDER BY created_at DESC LIMIT 30",
    req.user.id,
  ).map((t) => {
    let meta = {};
    try { meta = JSON.parse(t.meta || '{}'); } catch { /* ignore */ }
    return { id: t.id, type: t.type, amount: -t.amount, meta, createdAt: t.created_at };
  });
  res.json({
    active: active.map((r) => listingWithItem(r, req.user.id)),
    history: history.map((r) => ({ ...listingWithItem(r, req.user.id), buyer: r.buyer_username || null, soldAt: r.sold_at })),
    purchases,
  });
});

// ---------------- Bot market ----------------

function botConfig() {
  const multipliers = getJsonSetting('bot_multipliers', {});
  const merged = {};
  for (const r of RARITIES) merged[r] = Math.max(0.05, Math.min(1, Number(multipliers[r] ?? RARITY_INFO[r].bot)));
  return { multipliers: merged, markup: Math.max(1, Number(getSetting('bot_resale_markup', '1.25')) || 1.25) };
}

export function botOfferFor(item, cfg = botConfig()) {
  const mult = cfg.multipliers[item.rarity] ?? RARITY_INFO[item.rarity].bot;
  return Math.max(1, Math.round(item.base_value * mult));
}

router.get('/bot/info', (_req, res) => {
  const cfg = botConfig();
  res.json({
    multipliers: cfg.multipliers,
    markup: cfg.markup,
    stockCount: get('SELECT COUNT(*) AS c FROM bot_stock WHERE sold = 0').c,
    rarityColors: Object.fromEntries(RARITIES.map((r) => [r, RARITY_INFO[r].color])),
  });
});

router.get('/bot/stock', (req, res) => {
  const { page, limit, offset } = parsePagination(req.query, 24, 60);
  const where = ['bs.sold = 0', 'it.is_active = 1'];
  const params = [];
  if (req.query.category && CATEGORIES.includes(String(req.query.category))) { where.push('it.category = ?'); params.push(String(req.query.category)); }
  if (req.query.rarity && RARITIES.includes(String(req.query.rarity))) { where.push('it.rarity = ?'); params.push(String(req.query.rarity)); }
  const sortMap = { newest: 'bs.created_at DESC', price_asc: 'bs.sale_price ASC', price_desc: 'bs.sale_price DESC', value_desc: 'it.base_value DESC' };
  const order = sortMap[String(req.query.sort || 'newest')] || sortMap.newest;
  const total = get(`SELECT COUNT(*) AS c FROM bot_stock bs JOIN items it ON it.id = bs.item_id WHERE ${where.join(' AND ')}`, ...params).c;
  const rows = all(
    `SELECT bs.id, bs.sale_price, bs.offer_price, bs.created_at, it.id AS item_id, it.name, it.category, it.rarity, it.quality, it.collection,
            it.description, it.base_value, it.color, it.accent, it.pattern, it.image_url, it.model_url
     FROM bot_stock bs JOIN items it ON it.id = bs.item_id WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`,
    ...params, limit, offset,
  );
  res.json({
    page, limit, total,
    items: rows.map((r) => ({
      stockId: r.id, price: r.sale_price, createdAt: r.created_at,
      item: { id: r.item_id, name: r.name, category: r.category, rarity: r.rarity, quality: r.quality, collection: r.collection, description: r.description, baseValue: r.base_value, color: r.color, accent: r.accent, pattern: r.pattern, imageUrl: r.image_url ?? null, modelUrl: r.model_url ?? null },
    })),
  });
});

router.post('/bot/sell', requireAuth, rateLimit({ windowMs: 60000, max: 30, keyFn: (req) => `botsell:${req.user.id}` }), asyncRoute(async (req, res) => {
  const { inventoryId } = z.object({ inventoryId: z.number().int().positive() }).parse(req.body);
  const out = tx(() => {
    const inv = get(
      'SELECT i.*, it.name, it.base_value, it.rarity FROM inventory i JOIN items it ON it.id = i.item_id WHERE i.id = ?',
      inventoryId,
    );
    if (!inv || inv.user_id !== req.user.id) err(404, 'INVENTORY_NOT_FOUND');
    if (inv.is_locked) err(409, 'ITEM_LOCKED');
    if (inv.is_listed) err(409, 'ITEM_LISTED');
    const cfg = botConfig();
    const offer = botOfferFor(inv, cfg);
    const salePrice = Math.max(offer, Math.round(offer * cfg.markup));
    const del = run('DELETE FROM inventory WHERE id = ? AND user_id = ? AND is_locked = 0 AND is_listed = 0', inventoryId, req.user.id);
    if (del.changes !== 1) err(409, 'ITEM_NOT_AVAILABLE');
    const ts = now();
    const stock = run(
      'INSERT INTO bot_stock(item_id, source_user_id, offer_price, sale_price, created_at) VALUES (?, ?, ?, ?, ?)',
      inv.item_id, req.user.id, offer, salePrice, ts,
    );
    const balance = changeBalance(req.user.id, offer, 'bot_sale', `inventory:${inventoryId}`, { inventoryId, itemId: inv.item_id, itemName: inv.name, offer });
    run('INSERT INTO item_price_history(item_id, price, source, created_at) VALUES (?, ?, ?, ?)', inv.item_id, offer, 'bot', ts);
    notify(req.user.id, 'bot_sale', { itemName: inv.name, amount: offer });
    addXp(req.user.id, 8);
    unlockAchievement(req.user.id, 'first_sale');
    progressMission(req.user.id, 'sell_bot');
    return { balance, amount: offer, stockId: stock.lastInsertRowid, itemName: inv.name };
  });
  broadcast({ type: 'bot:stock' });
  res.json(out);
}));

router.post('/bot/stock/:id/buy', requireAuth, rateLimit({ windowMs: 60000, max: 30, keyFn: (req) => `botbuy:${req.user.id}` }), asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const out = tx(() => {
    const row = get(
      'SELECT bs.*, it.name FROM bot_stock bs JOIN items it ON it.id = bs.item_id WHERE bs.id = ?',
      id,
    );
    if (!row) err(404, 'STOCK_NOT_FOUND');
    if (row.sold) err(409, 'STOCK_SOLD');
    const ts = now();
    const balance = changeBalance(req.user.id, -row.sale_price, 'bot_purchase', `bot_stock:${id}`, { stockId: id, itemId: row.item_id, itemName: row.name });
    const upd = run('UPDATE bot_stock SET sold = 1, buyer_id = ?, sold_at = ? WHERE id = ? AND sold = 0', req.user.id, ts, id);
    if (upd.changes !== 1) err(409, 'STOCK_SOLD');
    const inv = run(
      "INSERT INTO inventory(user_id, item_id, acquired_from, ref, created_at) VALUES (?, ?, 'bot', ?, ?)",
      req.user.id, row.item_id, `bot_stock:${id}`, ts,
    );
    run('INSERT INTO item_price_history(item_id, price, source, created_at) VALUES (?, ?, ?, ?)', row.item_id, row.sale_price, 'bot_resale', ts);
    addXp(req.user.id, 8);
    progressMission(req.user.id, 'use_market');
    return { balance, inventoryId: inv.lastInsertRowid, itemName: row.name, price: row.sale_price };
  });
  broadcast({ type: 'bot:stock' });
  res.json(out);
}));

router.get('/bot/history', requireAuth, (req, res) => {
  const rows = all("SELECT * FROM transactions WHERE user_id = ? AND type IN ('bot_sale','bot_purchase') ORDER BY created_at DESC LIMIT 50", req.user.id);
  res.json({
    items: rows.map((t) => {
      let meta = {};
      try { meta = JSON.parse(t.meta || '{}'); } catch { /* ignore */ }
      return { id: t.id, type: t.type, amount: t.amount, meta, createdAt: t.created_at };
    }),
  });
});

router.get('/market/stats', (_req, res) => {
  const active = get("SELECT COUNT(*) AS c, COALESCE(MIN(price), 0) AS min_price, COALESCE(MAX(price), 0) AS max_price FROM listings WHERE status = 'active'");
  const sold24 = get("SELECT COUNT(*) AS c FROM listings WHERE status = 'sold' AND sold_at >= ?", now() - 86400000).c;
  res.json({
    activeListings: active.c,
    minPrice: active.min_price,
    maxPrice: active.max_price,
    sold24h: sold24,
  });
});

export default router;
