# MIRSA CASE

Virtual CS2-style skin collection, case opening, marketplace and trading platform.
All credits and items are virtual. There are no real-money deposits, withdrawals or cash-outs.

## 1. What is in this package

```
MIRSA_CASE/
  frontend/        React 19 + TypeScript + Vite + Tailwind v4 + React Three Fiber UI
  backend/         Node.js + Express API, WebSocket server, game logic, SQLite persistence
  database/        schema.sql (generated from the live schema) and database notes
  assets/          catalog template (JSON) and notes about the original art
  documentation/   installation, architecture, API, admin, catalog, testing, deployment, attribution
  deployment/      systemd unit, nginx config, start script
  README.md        this file
  .env.example     environment template
  requirements.txt notes on runtime requirements (the backend is Node.js, not Python)
  package.json     root scripts (install, build, start, test)
```

## 2. Technology choices and environment limits

The preferred stack was Django / DRF / Channels / PostgreSQL / Redis. This build environment
has no Python, PostgreSQL or Redis server, so compatible alternatives were implemented:

| Preferred | Used here | Why |
|---|---|---|
| Django + DRF | Node.js 24 + Express 4 | Same language as the frontend, one runtime, REST API with zod validation, RBAC middleware and audit logging. |
| Django Channels | `ws` WebSocket server (`backend/server/realtime.js`) | Authenticated by the same httpOnly cookie as the REST API. |
| PostgreSQL | SQLite through Node's built-in `node:sqlite` (`DatabaseSync`) | No database server is available in the sandbox. The file database (`backend/data/mirsa.db`) is persistent and all multi-step economy operations run in `BEGIN IMMEDIATE` transactions. |
| Redis | In-process rate limiter and in-memory presence map | Single-process deployment. |
| SMTP mail | Verification / reset tokens returned by the API when `EXPOSE_DEV_TOKENS=1` | No mail server in the sandbox. Set `EXPOSE_DEV_TOKENS=0` in production and integrate a mail provider. |

## 3. Quick start

Requirements: Node.js 22.5 or newer (Node 24 LTS recommended). `node:sqlite` is built in.

### One command (installs, builds and starts)

Windows: double-click `RUN_WINDOWS.cmd`, or type:

```
npm run all
```

This copies `.env.example` to `backend/.env` if it is missing, installs the packages,
builds the site and starts the server on http://localhost:3001.

### Manual steps

```bash
# 1. install dependencies for backend and frontend
npm run install:all

# 2. create the backend environment file and set a strong admin password
cp .env.example backend/.env
#    edit backend/.env -> ADMIN_EMAIL / ADMIN_PASSWORD, EXPOSE_DEV_TOKENS=0 for production

# 3. build the frontend into backend/dist
npm run build

# 4. start the server (API + built frontend on http://localhost:3001)
npm start
```

On the first start the server creates `backend/data/mirsa.db`, seeds 500 items, 10 cases with
pools, achievements and settings, and creates the administrator account from the environment:
email `sunnatmirzaliyev98@gmail.com`, username `Mirsamad`, administrator ID (`admin_code`) `90053555858`,
password `sunnat2026` (change it in `backend/.env`). The ID is an identifier, not a password.

Then open http://localhost:3001 in a browser.

### Development mode

```bash
npm run dev:backend     # API on :3001 with --watch
npm run dev:frontend    # Vite dev server on :5173, proxies /api, /uploads and /ws to :3001
```

## 4. Environment variables (backend/.env)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3001` | HTTP port. |
| `NODE_ENV` | `production` | Standard Node flag. |
| `ADMIN_USERNAME` | `Mirsamad` | Administrator username. |
| `ADMIN_ID` | `90053555858` | Administrator identifier (`admin_code`), usable as login identifier. |
| `ADMIN_EMAIL` | `sunnatmirzaliyev98@gmail.com` | Administrator email. Usable as login identifier; synced at every start. |
| `ADMIN_PASSWORD` | `sunnat2026` | Administrator password. Synced at every start while `ADMIN_SYNC_PASSWORD=1`. |
| `JWT_SECRET` | generated | Session signing key. If empty, a random key is created in `backend/data/.jwt-secret`. |
| `EXPOSE_DEV_TOKENS` | `1` | When `1`, verification and reset tokens are returned in API responses (no mail server). Set `0` in production. |
| `COOKIE_SECURE` | `0` | Set `1` when the site is served over HTTPS. |

## 5. Main features

- Accounts: registration, login, logout, bcrypt password hashing, httpOnly JWT cookie, email verification,
  forgot/reset password, profile, avatar, bio, online status, account suspension.
- Virtual economy: 200 starting credits, daily bonus with streak, missions, achievements, XP and levels,
  full transaction history. All balance changes happen on the server.
- 10 case categories, 500 seeded items, server-side weighted random draw, transparent probabilities,
  animated reveal, opening history. Prices are derived from pool expected value at about 90% RTP.
- Inventory: search, category / rarity filters, sorting, favourites, item detail with 3D preview, history.
- Marketplace: listings, filters, buy with confirmation, cancel, price history, live updates over WebSocket.
- Bot market: sell items to the platform bot (prices from admin-configured rarity multipliers), buy from bot stock.
- Player trading: request, accept/decline, add/remove items, item locking, both sides confirm, countdown, history.
- Friends, private chat with moderation, blocks, reports, notifications, leaderboards (daily / weekly / monthly / all-time, top 100).
- Admin panel: statistics, users, balance adjust, suspend, roles, cases and pool editor, items, catalog manager
  (JSON import/export, image upload, health checks), listings, reports, announcements, settings, admin logs, security log.
- Languages: Uzbek (default), Russian, English. Persistent language selection.
- 3D: procedural cases and item models (R3F), rotation, zoom, fullscreen, optional GLB/GLTF model per item,
  quality setting low / medium / high.

## 6. Catalog and images (CS2-style realistic catalog)

- The seeded catalog has 500 entries with original names across 10 categories and 7 rarities.
- Every item has a real picture in `frontend/public/items/` (WebP, 500 files) and every case has a picture in
  `frontend/public/cases/` (10 WebP crate pictures, plus SVG fallbacks). Both folders are served by the backend after `npm run build`, so the site
  needs no outside image host. Regenerate them with `node scripts/fetch-item-images.mjs` and
  `node scripts/make-case-art.mjs`.
- A real catalog manager is available at **Admin -> Catalog**: import a JSON catalog, export the whole catalog,
  check catalog health (missing images, duplicates, broken local files, category and rarity distribution).
- Images: upload PNG / JPEG / WebP up to 2 MB per item in **Admin -> Items** (stored in `backend/data/uploads/items/`,
  validated by magic bytes, served from `/uploads/...`), or set an `https://` URL to a licensed image.
  If an image is missing or fails to load, the UI falls back to the original SVG artwork.
- 3D models: `modelUrl` accepts a GLB/GLTF file stored under `/uploads/...` (local files only).
  A model that fails to load falls back to the procedural 3D model.
- Copyright: no CS2 / Valve assets are included or downloaded. The catalog can import metadata for items you have
  the right to use. See `documentation/ASSET_ATTRIBUTION.md`.

## 7. Tests

```bash
# API end-to-end (70 checks). Needs a running server and backend/.env with ADMIN_PASSWORD.
npm run test:smoke

# Catalog manager end-to-end (25 checks): import, export, upload, validation, cleanup.
npm run test:catalog

# Frontend type check
npm run typecheck
```

See `documentation/TESTING.md` for what is covered and what was verified.

## 8. Security summary

- bcrypt password hashes, JWT in httpOnly SameSite=Lax cookie, CSRF header requirement (`x-requested-with: mirsa`),
  no CORS, security headers and Content-Security-Policy, rate limits, zod validation on every input,
  parameterised SQL, RBAC (`requireAuth`, `requireAdmin`), ownership checks, atomic transactions,
  item locking during trades, upload validation by content type and magic bytes, audit log for every admin action,
  login attempt log, secure error handling (no stack traces to clients).

## 9. Documentation index

- `documentation/INSTALLATION.md` - install and run, verify the installation
- `documentation/ARCHITECTURE.md` - architecture, folders, database schema, security model
- `documentation/API.md` - API reference
- `documentation/ADMIN_GUIDE.md` - administrator guide
- `documentation/CATALOG_MANAGER.md` - catalog JSON format, image upload and asset rules
- `documentation/TESTING.md` - test instructions and verified results
- `documentation/DEPLOYMENT.md` - production deployment (systemd, nginx, HTTPS)
- `documentation/ASSET_ATTRIBUTION.md` - asset licensing and attribution
- `deployment/README.md` - deployment file reference
- `database/README.md` - database notes

## Render ga joylash va admin panel

1. Bu papkani GitHub ga yuklang. Render da **New -> Blueprint** ni tanlang (`render.yaml` avtomatik o'qiladi).
2. `render.yaml` da admin emaili `sunnatmirzaliyev98@gmail.com` va paroli `sunnat2026` belgilangan. Render dashboardida o'zgartirish mumkin.
3. Deploy tugagach saytni oching va **login** sahifasida `sunnatmirzaliyev98@gmail.com` va `sunnat2026` bilan kiring. Admin panel avtomatik ochiladi.

Server har ishga tushganda administrator akkauntini tekshiradi va `ADMIN_PASSWORD` bilan moslaydi
(`ADMIN_SYNC_PASSWORD=1`). Shu sabab bilan admin panelga kirish har doim ishlaydi.
Sayt ichida parolni o'zgartirsangiz, `ADMIN_SYNC_PASSWORD=0` qilib qo'ying.

Eslatma: bepul rejada disk doimiy emas, shuning uchun har deploy da baza (foydalanuvchilar)
yangidan boshlanadi. Doimiy saqlash uchun `backend/data` ga disk ulang (Render: Disks).

Rasm va rasmlar: 500 ta buyum rasmi `frontend/public/items/`, 10 ta keys rasmi
`frontend/public/cases/` ichida turadi. Sayt tashqi rasm serveriga bog'liq emas.

## Kirish va balans (yangilanish)
O‘rnatish: `npm run install:all`, `.env.example` dan `backend/.env` yarating, `npm run build`, `npm start` (Node 22.5+), so‘ng http://localhost:3001.
Kirish endi cookie va `Authorization: Bearer` orqali ishlaydi. `/credits` sahifasi Telegram yordamiga yo‘naltiradi.
