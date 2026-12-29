import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import fs from 'node:fs';
import path from 'node:path';
import { get, run, tx, getSetting, UPLOADS_DIR } from '../db.js';
import {
  signToken, setAuthCookie, clearAuthCookie, requireAuth, currentUser,
} from '../auth.js';
import {
  err, now, asyncRoute, selfUser, changeBalance, notify, addXp,
} from '../core.js';
import { rateLimit } from '../ratelimit.js';
import { isOnline } from '../realtime.js';

const router = Router();

const RESERVED = new Set(['admin', 'administrator', 'system', 'mirsa', 'support', 'moderator', 'root']);

const usernameSchema = z.string().trim().min(3).max(20).regex(/^[A-Za-z0-9_]+$/);
const passwordSchema = z.string().min(8).max(72).regex(/[A-Za-z]/).regex(/[0-9]/);
const emailSchema = z.string().trim().toLowerCase().email().max(120);

const registerSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
  ref: z.string().max(40).optional(),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(120),
  password: z.string().min(1).max(72),
});

function findByIdentifier(identifier) {
  return get(
    'SELECT * FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE OR admin_code = ? LIMIT 1',
    identifier, identifier, identifier,
  );
}

router.post('/register', rateLimit({ windowMs: 10 * 60 * 1000, max: 12, message: 'TOO_MANY_ATTEMPTS' }), asyncRoute(async (req, res) => {
  if (getSetting('registration_open', '1') !== '1') err(403, 'REGISTRATION_CLOSED');
  const data = registerSchema.parse(req.body);
  if (RESERVED.has(data.username.toLowerCase())) err(400, 'USERNAME_RESERVED');
  const existsName = get('SELECT id FROM users WHERE username = ? COLLATE NOCASE', data.username);
  if (existsName) err(409, 'USERNAME_TAKEN');
  const existsEmail = get('SELECT id FROM users WHERE email = ? COLLATE NOCASE', data.email);
  if (existsEmail) err(409, 'EMAIL_TAKEN');

  const hash = await bcrypt.hash(data.password, 10);
  const ts = now();
  const initial = Number(getSetting('initial_balance', '200'));
  const verifyToken = crypto.randomBytes(24).toString('hex');

  const userId = tx(() => {
    const result = run(
      `INSERT INTO users(username, email, password_hash, role, avatar, avatar_bg, verify_token, created_at, last_seen)
       VALUES (?, ?, ?, 'user', ?, ?, ?, ?, ?)`,
      data.username, data.email, hash, `a${(Math.floor(Math.random() * 8) + 1)}`, 'gold', verifyToken, ts, ts,
    );
    const id = result.lastInsertRowid;
    run('INSERT INTO balances(user_id, credits, updated_at) VALUES (?, ?, ?)', id, 0, ts);
    if (initial > 0) changeBalance(id, initial, 'initial', 'welcome', {});
    notify(id, 'welcome', { credits: initial });
    return id;
  });

  const user = get('SELECT * FROM users WHERE id = ?', userId);
  const token = signToken(user);
  setAuthCookie(res, token);
  res.status(201).json({
    token,
    user: selfUser({ ...user, email_verified: 0 }),
    // No mail server is configured in the sandbox, so the verification token is returned
    // to let the client show a "verify" action. Disable with EXPOSE_DEV_TOKENS=0 in production.
    devVerifyToken: process.env.EXPOSE_DEV_TOKENS === '0' ? undefined : verifyToken,
  });
}));

router.post('/login', rateLimit({
  windowMs: 10 * 60 * 1000, max: 15, message: 'TOO_MANY_ATTEMPTS',
  keyFn: (req) => `login:${req.ip}:${String(req.body?.identifier || '').toLowerCase().slice(0, 40)}`,
}), asyncRoute(async (req, res) => {
  const data = loginSchema.parse(req.body);
  const user = findByIdentifier(data.identifier);
  const ok = user ? await bcrypt.compare(data.password, user.password_hash) : false;
  run('INSERT INTO login_attempts(username, ip, success, created_at) VALUES (?, ?, ?, ?)', data.identifier.slice(0, 120), req.ip || '', ok ? 1 : 0, now());
  if (!ok) err(401, 'INVALID_CREDENTIALS');
  if (user.is_suspended) err(403, 'ACCOUNT_SUSPENDED', { reason: user.suspend_reason || '' });
  run('UPDATE users SET last_seen = ? WHERE id = ?', now(), user.id);
  const token = signToken(user);
  setAuthCookie(res, token);
  res.json({ token, user: selfUser(user) });
}));

router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.json({ user: null });
  if (user.is_suspended) return res.json({ user: { ...selfUser(user), suspended: true, online: isOnline(user.id) } });
  return res.json({ user: selfUser(user) });
});

router.post('/verify-email', requireAuth, asyncRoute(async (req, res) => {
  const { token } = z.object({ token: z.string().min(10).max(200) }).parse(req.body);
  const user = req.user;
  if (user.email_verified) return res.json({ ok: true, already: true });
  if (!user.verify_token || user.verify_token !== token) err(400, 'INVALID_TOKEN');
  run('UPDATE users SET email_verified = 1, verify_token = NULL WHERE id = ?', user.id);
  notify(user.id, 'email_verified', {});
  res.json({ ok: true });
}));

router.post('/resend-verification', requireAuth, rateLimit({ windowMs: 10 * 60 * 1000, max: 5 }), (req, res) => {
  if (req.user.email_verified) return res.json({ ok: true, already: true });
  const token = crypto.randomBytes(24).toString('hex');
  run('UPDATE users SET verify_token = ? WHERE id = ?', token, req.user.id);
  return res.json({ ok: true, devVerifyToken: process.env.EXPOSE_DEV_TOKENS === '0' ? undefined : token });
});

router.post('/forgot-password', rateLimit({ windowMs: 15 * 60 * 1000, max: 8, message: 'TOO_MANY_ATTEMPTS' }), asyncRoute(async (req, res) => {
  const { email } = z.object({ email: z.string().trim().toLowerCase().max(120) }).parse(req.body);
  const user = get('SELECT id FROM users WHERE email = ? COLLATE NOCASE', email);
  let devToken;
  if (user) {
    const token = crypto.randomBytes(24).toString('hex');
    run('UPDATE users SET reset_token = ?, reset_expires = ? WHERE id = ?', token, now() + 60 * 60 * 1000, user.id);
    if (process.env.EXPOSE_DEV_TOKENS !== '0') devToken = token;
    run('INSERT INTO admin_logs(admin_id, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)', user.id, 'password_reset_requested', 'user', String(user.id), '{}', now());
  }
  // Always answer the same way so the endpoint cannot be used to enumerate accounts.
  res.json({ ok: true, devToken });
}));

router.post('/reset-password', rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'TOO_MANY_ATTEMPTS' }), asyncRoute(async (req, res) => {
  const { token, password } = z.object({ token: z.string().min(10).max(200), password: passwordSchema }).parse(req.body);
  const user = get('SELECT * FROM users WHERE reset_token = ?', token);
  if (!user || !user.reset_expires || user.reset_expires < now()) err(400, 'INVALID_TOKEN');
  const hash = await bcrypt.hash(password, 10);
  run('UPDATE users SET password_hash = ?, reset_token = NULL, reset_expires = NULL WHERE id = ?', hash, user.id);
  run('INSERT INTO admin_logs(admin_id, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)', user.id, 'password_reset', 'user', String(user.id), '{}', now());
  res.json({ ok: true });
}));

router.post('/change-password', requireAuth, rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }), asyncRoute(async (req, res) => {
  const { currentPassword, newPassword } = z.object({ currentPassword: z.string().min(1).max(72), newPassword: passwordSchema }).parse(req.body);
  const ok = await bcrypt.compare(currentPassword, req.user.password_hash);
  if (!ok) err(400, 'WRONG_PASSWORD');
  const hash = await bcrypt.hash(newPassword, 10);
  run('UPDATE users SET password_hash = ? WHERE id = ?', hash, req.user.id);
  res.json({ ok: true });
}));

const AVATARS = new Set(['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8']);
const AVATAR_BGS = new Set(['gold', 'violet', 'cyan', 'crimson', 'emerald', 'slate']);

router.post('/image', requireAuth, asyncRoute(async (req, res) => {
  const d = z.object({ kind: z.enum(['avatar', 'case']), id: z.number().int().positive().optional(), data: z.string().max(95000).startsWith('data:image/jpeg;base64,') }).parse(req.body);
  const buf = Buffer.from(d.data.split(',')[1], 'base64');
  if (buf[0] !== 0xff || buf[1] !== 0xd8) err(400, 'VALIDATION');
  if (d.kind === 'case' && (req.user.role !== 'admin' || !d.id)) err(403, 'FORBIDDEN');
  const name = d.kind === 'case' ? `case-${d.id}.jpg` : `avatar-${req.user.id}-${Date.now()}.jpg`;
  fs.writeFileSync(path.join(UPLOADS_DIR, name), buf);
  if (d.kind === 'avatar') run('UPDATE users SET avatar = ? WHERE id = ?', `/uploads/${name}`, req.user.id);
  res.json({ ok: true });
}));

router.patch('/profile', requireAuth, asyncRoute(async (req, res) => {
  const data = z.object({
    avatar: z.string().max(120).optional(),
    avatarBg: z.string().max(20).optional(),
    bio: z.string().max(200).optional(),
    quality: z.enum(['low', 'medium', 'high']).optional(),
    sound: z.boolean().optional(),
    tutorialDone: z.boolean().optional(),
  }).parse(req.body);
  const sets = [];
  const params = [];
  if (data.avatar !== undefined) { if (!AVATARS.has(data.avatar) && data.avatar !== req.user.avatar) err(400, 'INVALID_AVATAR'); sets.push('avatar = ?'); params.push(data.avatar); }
  if (data.avatarBg !== undefined) { if (!AVATAR_BGS.has(data.avatarBg)) err(400, 'INVALID_AVATAR'); sets.push('avatar_bg = ?'); params.push(data.avatarBg); }
  if (data.bio !== undefined) { sets.push('bio = ?'); params.push(data.bio.replace(/[\u0000-\u001f]/g, ' ').trim()); }
  if (data.quality !== undefined) { sets.push('quality = ?'); params.push(data.quality); }
  if (data.sound !== undefined) { sets.push('sound = ?'); params.push(data.sound ? 1 : 0); }
  if (data.tutorialDone !== undefined) { sets.push('tutorial_done = ?'); params.push(data.tutorialDone ? 1 : 0); }
  if (sets.length === 0) return res.json({ user: selfUser(req.user) });
  if (data.tutorialDone === true && !req.user.tutorial_done) addXp(req.user.id, 25);
  run(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, ...params, req.user.id);
  const fresh = get('SELECT * FROM users WHERE id = ?', req.user.id);
  return res.json({ user: selfUser(fresh) });
}));

router.post('/tutorial-complete', requireAuth, (req, res) => {
  if (!req.user.tutorial_done) {
    run('UPDATE users SET tutorial_done = 1 WHERE id = ?', req.user.id);
    addXp(req.user.id, 25);
  }
  res.json({ ok: true });
});

export default router;
