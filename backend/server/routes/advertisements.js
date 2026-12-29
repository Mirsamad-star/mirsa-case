import express, { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { get, all, run, tx, UPLOADS_DIR } from '../db.js';
import { requireAdmin } from '../auth.js';
import { err, now, asyncRoute, adminLog } from '../core.js';
import { broadcast } from '../realtime.js';

export const publicAdvertisementsRouter = Router();
export const adminAdvertisementsRouter = Router();
adminAdvertisementsRouter.use(requireAdmin);

const BANNER_DIR = path.join(UPLOADS_DIR, 'advertisements');
const IMAGE_TYPES = {
  'image/png': { ext: 'png', magic: (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  'image/jpeg': { ext: 'jpg', magic: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/webp': { ext: 'webp', magic: (b) => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
};

// Effective status is computed on the server from the stored state and the current time.
// Only `published` is shown to users; `published` before the start date is `scheduled`.
function effectiveStatus(row, ts = now()) {
  if (!row) return null;
  if (row.status === 'draft') return 'draft';
  if (ts >= row.ends_at) return 'expired';
  if (row.status === 'paused') return 'paused';
  if (ts < row.starts_at) return 'scheduled';
  return 'published';
}

function rowPrizes(row) {
  return [1, 2, 3].map((position) => ({
    position,
    enabled: !!row[`prize${position}_enabled`],
    amount: Number(row[`prize${position}_amount`] || 0),
  }));
}

function serializeAd(row, ts = now()) {
  const prizes = rowPrizes(row);
  return {
    id: row.id,
    title: row.title,
    headline: row.headline,
    description: row.description || '',
    bannerUrl: row.banner_url || null,
    bannerMobileUrl: row.banner_mobile_url || null,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    currency: row.currency,
    prizes,
    prizeMessage: row.prize_message || '',
    totalPrize: prizes.reduce((sum, p) => sum + (p.enabled ? p.amount : 0), 0),
    status: effectiveStatus(row, ts),
    storedStatus: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at || null,
  };
}

const bannerUrlSchema = z.string().trim().max(600).refine((v) => {
  if (v === '') return true;
  if (/^\/uploads\/advertisements\/[A-Za-z0-9._-]+$/.test(v) && !v.includes('..')) return true;
  try {
    const u = new URL(v);
    return u.protocol === 'https:';
  } catch { return false; }
}, { message: 'INVALID_ASSET_URL' });

const prizeSchema = z.object({
  position: z.number().int().min(1).max(3),
  enabled: z.boolean(),
  amount: z.number().int().min(0).max(999_999_999_999),
});
const prizesSchema = z.array(prizeSchema).length(3);

const baseFields = {
  title: z.string().trim().min(2).max(80),
  headline: z.string().trim().min(2).max(120),
  description: z.string().trim().max(600),
  bannerUrl: bannerUrlSchema.nullable(),
  bannerMobileUrl: bannerUrlSchema.nullable(),
  startsAt: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  endsAt: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  currency: z.enum(['UZS', 'USD']),
  prizes: prizesSchema,
  prizeMessage: z.string().trim().max(400),
};

const createSchema = z.object({
  ...baseFields,
  description: baseFields.description.optional().default(''),
  bannerUrl: baseFields.bannerUrl.optional().default(null),
  bannerMobileUrl: baseFields.bannerMobileUrl.optional().default(null),
  prizeMessage: baseFields.prizeMessage.optional().default(''),
  status: z.enum(['draft', 'published']).optional().default('draft'),
});

const updateSchema = z.object(baseFields).partial().extend({
  status: z.enum(['draft', 'published', 'paused']).optional(),
});

function normalizePrizes(prizes) {
  const byPosition = new Map(prizes.map((p) => [p.position, p]));
  if (byPosition.size !== 3) err(400, 'AD_INVALID_PRIZES');
  const normalized = [1, 2, 3].map((position) => {
    const p = byPosition.get(position);
    return { position, enabled: !!p.enabled, amount: p.enabled ? p.amount : 0 };
  });
  if (!normalized[0].enabled) err(400, 'AD_FIRST_PRIZE_REQUIRED');
  if (normalized.some((p) => p.enabled && p.amount < 1)) err(400, 'AD_PRIZE_REQUIRED');
  return normalized;
}

function validateDates(startsAt, endsAt) {
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt <= startsAt) err(400, 'AD_INVALID_DATES');
}

function prizeColumns(prizes) {
  const byPosition = new Map(prizes.map((p) => [p.position, p]));
  return [1, 2, 3].flatMap((position) => {
    const p = byPosition.get(position);
    return [p.enabled ? 1 : 0, p.enabled ? p.amount : 0];
  });
}

function cleanupBannerIfUnused(url) {
  if (!url || !url.startsWith('/uploads/advertisements/')) return;
  if (get('SELECT id FROM advertisements WHERE banner_url = ? OR banner_mobile_url = ? LIMIT 1', url, url)) return;
  const base = path.basename(url);
  const abs = path.join(BANNER_DIR, base);
  if (!abs.startsWith(BANNER_DIR + path.sep)) return;
  try { fs.unlinkSync(abs); } catch { /* file already gone */ }
}

// ---------------- Public website ----------------

publicAdvertisementsRouter.get('/advertisements/active', (_req, res) => {
  const ts = now();
  const row = get(
    "SELECT * FROM advertisements WHERE status = 'published' AND starts_at <= ? AND ends_at > ? ORDER BY published_at DESC, id DESC LIMIT 1",
    ts, ts,
  );
  res.setHeader('Cache-Control', 'no-store');
  res.json({ advertisement: row ? serializeAd(row, ts) : null, now: ts });
});

// ---------------- Admin panel ----------------

adminAdvertisementsRouter.get('/', (_req, res) => {
  const ts = now();
  const rows = all('SELECT * FROM advertisements ORDER BY created_at DESC, id DESC');
  const items = rows.map((row) => serializeAd(row, ts));
  res.json({ items, now: ts, counts: {
    total: items.length,
    published: items.filter((a) => a.status === 'published').length,
    scheduled: items.filter((a) => a.status === 'scheduled').length,
    draft: items.filter((a) => a.status === 'draft').length,
    paused: items.filter((a) => a.status === 'paused').length,
    expired: items.filter((a) => a.status === 'expired').length,
  } });
});

adminAdvertisementsRouter.post('/banner', express.raw({ type: Object.keys(IMAGE_TYPES), limit: '5mb' }), asyncRoute(async (req, res) => {
  const type = IMAGE_TYPES[req.headers['content-type']];
  const buf = req.body;
  if (!type || !Buffer.isBuffer(buf) || !type.magic(buf)) err(400, 'INVALID_IMAGE');
  fs.mkdirSync(BANNER_DIR, { recursive: true });
  const filename = `ad-${Date.now()}-${crypto.randomBytes(5).toString('hex')}.${type.ext}`;
  fs.writeFileSync(path.join(BANNER_DIR, filename), buf);
  const imageUrl = `/uploads/advertisements/${filename}`;
  adminLog(req.user.id, 'advertisement_banner_upload', 'advertisement', null, { imageUrl, bytes: buf.length, contentType: req.headers['content-type'] });
  res.json({ ok: true, imageUrl, bytes: buf.length });
}));

adminAdvertisementsRouter.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const row = Number.isInteger(id) ? get('SELECT * FROM advertisements WHERE id = ?', id) : null;
  if (!row) err(404, 'AD_NOT_FOUND');
  res.json({ advertisement: serializeAd(row) });
});

adminAdvertisementsRouter.post('/', asyncRoute(async (req, res) => {
  const data = createSchema.parse(req.body);
  const prizes = normalizePrizes(data.prizes);
  validateDates(data.startsAt, data.endsAt);
  const ts = now();
  if (data.status === 'published' && data.endsAt <= ts) err(400, 'AD_ALREADY_EXPIRED');
  const cols = prizeColumns(prizes);
  const id = tx(() => {
    const result = run(
      `INSERT INTO advertisements(title, headline, description, banner_url, banner_mobile_url, starts_at, ends_at, currency,
         prize1_enabled, prize2_enabled, prize3_enabled, prize1_amount, prize2_amount, prize3_amount,
         prize_message, status, created_by, created_at, updated_at, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      data.title, data.headline, data.description || '', data.bannerUrl || null, data.bannerMobileUrl || null, data.startsAt, data.endsAt, data.currency,
      cols[0], cols[2], cols[4], cols[1], cols[3], cols[5],
      data.prizeMessage || '', data.status, req.user.id, ts, ts, data.status === 'published' ? ts : null,
    );
    adminLog(req.user.id, data.status === 'published' ? 'advertisement_publish' : 'advertisement_create', 'advertisement', result.lastInsertRowid, {
      title: data.title, status: data.status, startsAt: data.startsAt, endsAt: data.endsAt, totalPrize: prizes.reduce((s, p) => s + p.amount, 0),
    });
    return result.lastInsertRowid;
  });
  broadcast({ type: 'advertisement:update' });
  res.status(201).json({ advertisement: serializeAd(get('SELECT * FROM advertisements WHERE id = ?', id), ts) });
}));

adminAdvertisementsRouter.patch('/:id', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const row = Number.isInteger(id) ? get('SELECT * FROM advertisements WHERE id = ?', id) : null;
  if (!row) err(404, 'AD_NOT_FOUND');
  const data = updateSchema.parse(req.body);
  const ts = now();

  const prizes = data.prizes !== undefined ? normalizePrizes(data.prizes) : rowPrizes(row);
  const title = data.title !== undefined ? data.title : row.title;
  const headline = data.headline !== undefined ? data.headline : row.headline;
  const description = data.description !== undefined ? data.description : (row.description || '');
  const bannerUrl = data.bannerUrl !== undefined ? (data.bannerUrl || null) : (row.banner_url || null);
  const bannerMobileUrl = data.bannerMobileUrl !== undefined ? (data.bannerMobileUrl || null) : (row.banner_mobile_url || null);
  const startsAt = data.startsAt !== undefined ? data.startsAt : row.starts_at;
  const endsAt = data.endsAt !== undefined ? data.endsAt : row.ends_at;
  const currency = data.currency !== undefined ? data.currency : row.currency;
  const prizeMessage = data.prizeMessage !== undefined ? data.prizeMessage : (row.prize_message || '');
  const nextStored = data.status !== undefined ? data.status : row.status;

  validateDates(startsAt, endsAt);
  if (data.status === 'published' && endsAt <= ts) err(400, 'AD_ALREADY_EXPIRED');
  const cols = prizeColumns(prizes);
  const publishedAt = data.status === 'published' ? ts : (row.published_at || null);

  tx(() => {
    run(
      `UPDATE advertisements SET title = ?, headline = ?, description = ?, banner_url = ?, banner_mobile_url = ?, starts_at = ?, ends_at = ?, currency = ?,
         prize1_enabled = ?, prize2_enabled = ?, prize3_enabled = ?, prize1_amount = ?, prize2_amount = ?, prize3_amount = ?,
         prize_message = ?, status = ?, updated_at = ?, published_at = ?
       WHERE id = ?`,
      title, headline, description, bannerUrl, bannerMobileUrl, startsAt, endsAt, currency,
      cols[0], cols[2], cols[4], cols[1], cols[3], cols[5],
      prizeMessage, nextStored, ts, publishedAt, id,
    );
    const action = data.status !== undefined && data.status !== row.status
      ? (data.status === 'published' ? 'advertisement_publish' : data.status === 'paused' ? 'advertisement_pause' : 'advertisement_draft')
      : 'advertisement_update';
    adminLog(req.user.id, action, 'advertisement', id, {
      title, status: nextStored, previousStatus: row.status, startsAt, endsAt, totalPrize: prizes.reduce((s, p) => s + p.amount, 0),
    });
  });
  if (row.banner_url && row.banner_url !== bannerUrl) cleanupBannerIfUnused(row.banner_url);
  if (row.banner_mobile_url && row.banner_mobile_url !== bannerMobileUrl) cleanupBannerIfUnused(row.banner_mobile_url);
  broadcast({ type: 'advertisement:update' });
  res.json({ advertisement: serializeAd(get('SELECT * FROM advertisements WHERE id = ?', id), ts) });
}));

adminAdvertisementsRouter.delete('/:id', asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  const row = Number.isInteger(id) ? get('SELECT * FROM advertisements WHERE id = ?', id) : null;
  if (!row) err(404, 'AD_NOT_FOUND');
  tx(() => {
    run('DELETE FROM advertisements WHERE id = ?', id);
    adminLog(req.user.id, 'advertisement_delete', 'advertisement', id, { title: row.title, status: row.status });
  });
  cleanupBannerIfUnused(row.banner_url);
  cleanupBannerIfUnused(row.banner_mobile_url);
  broadcast({ type: 'advertisement:update' });
  res.json({ ok: true });
}));
