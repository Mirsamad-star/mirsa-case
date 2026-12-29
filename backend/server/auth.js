import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { get, ROOT } from './db.js';

export const COOKIE_NAME = 'mirsa_token';
const TOKEN_TTL_DAYS = 7;

function loadSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 24) return process.env.JWT_SECRET;
  const file = path.join(ROOT, 'data', '.jwt-secret');
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch { /* create below */ }
  const secret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}
export const JWT_SECRET = loadSecret();

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, username: user.username }, JWT_SECRET, {
    expiresIn: `${TOKEN_TTL_DAYS}d`,
    issuer: 'mirsa-case',
  });
}

export function verifyToken(token) {
  try {
    const payload = jwt.verify(token, JWT_SECRET, { issuer: 'mirsa-case' });
    if (!payload || typeof payload !== 'object' || !payload.sub) return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
    }
  }
  return out;
}

export function tokenFromRequest(req) {
  const auth = req.headers?.authorization;
  if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const cookies = parseCookies(req.headers?.cookie || '');
  return cookies[COOKIE_NAME] || null;
}

export function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === '1',
    maxAge: TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    path: '/',
  });
}
export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

// Resolves the current user from the request token. Returns null when not signed in.
export function currentUser(req) {
  const token = tokenFromRequest(req);
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload) return null;
  const user = get('SELECT * FROM users WHERE id = ?', payload.sub);
  if (!user) return null;
  return user;
}

export function requireAuth(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'UNAUTHORIZED' });
  if (user.is_suspended) return res.status(403).json({ error: 'ACCOUNT_SUSPENDED', reason: user.suspend_reason || '' });
  req.user = user;
  return next();
}

export function requireAdmin(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'UNAUTHORIZED' });
  if (user.is_suspended) return res.status(403).json({ error: 'ACCOUNT_SUSPENDED' });
  if (user.role !== 'admin') return res.status(403).json({ error: 'FORBIDDEN' });
  req.user = user;
  return next();
}

export function optionalAuth(req, _res, next) {
  const user = currentUser(req);
  if (user && !user.is_suspended) req.user = user;
  return next();
}
