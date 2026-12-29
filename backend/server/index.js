import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { ROOT, get, UPLOADS_DIR } from './db.js';
import { attachRealtime } from './realtime.js';
import { AppError } from './core.js';
import { seedIfNeeded } from './seed.js';
import { rateLimit } from './ratelimit.js';

import authRoutes from './routes/auth.js';
import economyRoutes from './routes/economy.js';
import gameRoutes from './routes/game.js';
import marketRoutes from './routes/market.js';
import tradeRoutes, { expireTrades } from './routes/trades.js';
import socialRoutes from './routes/social.js';
import adminRoutes from './routes/admin.js';
import { adminAdvertisementsRouter, publicAdvertisementsRouter } from './routes/advertisements.js';

const PORT = Number(process.env.PORT || 3001);
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// ---------- Security headers ----------
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' ws: wss:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  );
  next();
});

app.use(compression());
// Catalog import payloads are larger than normal API calls, so they get their own parser.
app.use('/api/admin/catalog/import', express.json({ limit: '4mb' }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

// CSRF protection: state-changing API calls must carry a custom header. Cross-site forms
// and simple requests cannot set it, and CORS is not enabled.
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    if (req.headers['x-requested-with'] !== 'mirsa') {
      return res.status(403).json({ error: 'CSRF_REJECTED' });
    }
  }
  return next();
});

// Broad API rate limit.
app.use('/api', rateLimit({
  windowMs: 60 * 1000, max: 400, message: 'RATE_LIMITED',
  keyFn: (req) => `api:${req.ip}`,
}));

// ---------- Routes ----------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: Date.now(), users: get('SELECT COUNT(*) AS c FROM users').c });
});
app.use('/api/auth', authRoutes);
app.use('/api/admin/advertisements', adminAdvertisementsRouter);
app.use('/api/admin', adminRoutes);
app.use('/api', economyRoutes);
app.use('/api', gameRoutes);
app.use('/api', marketRoutes);
app.use('/api', tradeRoutes);
app.use('/api', socialRoutes);
app.use('/api', publicAdvertisementsRouter);

app.use('/api', (_req, res) => res.status(404).json({ error: 'NOT_FOUND' }));

// ---------- Uploaded item images (served from data/uploads, never executed) ----------
app.use('/uploads', express.static(UPLOADS_DIR, {
  index: false,
  dotfiles: 'deny',
  setHeaders: (res) => res.setHeader('Cache-Control', 'public, max-age=2592000'),
}));
// A missing upload must be a 404, not the SPA fallback page.
app.use('/uploads', (_req, res) => res.status(404).json({ error: 'NOT_FOUND' }));

// ---------- Static frontend ----------
const DIST = path.join(ROOT, 'dist');
if (fs.existsSync(path.join(DIST, 'index.html'))) {
  app.use(express.static(DIST, {
    index: false,
    setHeaders: (res, filePath) => {
      if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  }));
  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(DIST, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.status(200).send('<h1>MIRSA CASE API</h1><p>Frontend is not built yet. Run <code>npm run build</code>.</p>');
  });
}

// ---------- Error handler ----------
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  if (res.headersSent) return;
  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.code, ...(err.data || {}) });
    return;
  }
  if (err?.name === 'ZodError') {
    res.status(400).json({ error: 'VALIDATION', issues: (err.issues || []).map((i) => ({ path: (i.path || []).join('.'), code: i.code })) });
    return;
  }
  if (err?.type === 'entity.parse.failed') { res.status(400).json({ error: 'INVALID_JSON' }); return; }
  if (err?.type === 'entity.too.large') { res.status(413).json({ error: 'PAYLOAD_TOO_LARGE' }); return; }
  console.error('[error]', req.method, req.path, err);
  res.status(500).json({ error: 'SERVER_ERROR' });
});

process.on('unhandledRejection', (e) => console.error('[unhandledRejection]', e));
process.on('uncaughtException', (e) => console.error('[uncaughtException]', e));

const server = http.createServer(app);
attachRealtime(server);

await seedIfNeeded();
setInterval(() => {
  try { expireTrades(); } catch (e) { console.error('[expireTrades]', e); }
}, 15000).unref?.();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[mirsa] server listening on http://0.0.0.0:${PORT}`);
});
