# Architecture

## Overview

```
Browser (React SPA)
   |  fetch /api/*  (cookie mirsa_token, header x-requested-with: mirsa)
   |  WebSocket /ws (same cookie, authenticated on connect)
   v
Express (backend/server/index.js)
   |-- security headers, CSP, CSRF header check, rate limit, JSON body limits
   |-- routes/auth.js      register, login, logout, me, profile, password, verification
   |-- routes/economy.js   daily bonus, missions, achievements, transactions, announcements, public stats
   |-- routes/game.js      cases, pool, open (RNG), inventory, items catalog
   |-- routes/market.js    listings, buy, cancel, bot market, price history
   |-- routes/trades.js    player-to-player trades, item locks, expiry
   |-- routes/social.js    profiles, leaderboard, friends, blocks, reports, chat, notifications
   |-- routes/admin.js     admin panel API, catalog manager, uploads
   |-- realtime.js         WebSocket hub (presence, chat, trades, market, drops, notifications)
   |-- db.js               SQLite schema + migrations + get/all/run/tx helpers
   +-- seed.js             items, cases, pools, settings, administrator
```

## Frontend folders

```
frontend/src/
  main.tsx, App.tsx        entry, lazy routes, RequireAuth (waits for session check)
  i18n/                    uz.ts, ru.ts, en.ts dictionaries, typed with Dict
  store/app.ts             zustand store (user, unread, presence, toasts, tutorial)
  lib/                     api client, authApi, realtime, sound, format, constants, error translation
  components/              ui.tsx primitives, Layout (AppLayout/GuestLayout), ItemCard, ItemIcon (ItemArt),
                           CaseArt, three/ (Viewers, CaseModel, WeaponModels)
  pages/                   Home, Auth, Dashboard, Cases, CaseDetail, Inventory, Market, Bot, Trades, TradeRoom,
                           Chat, Leaderboard, Notifications, Profile, Settings, Credits, NotFound
  pages/admin/             AdminLayout, AdminOverview, AdminUsers, AdminCases, AdminItems, AdminCatalog,
                           AdminMarket (+AdminReports), AdminSystem (announcements, settings, logs, security)
```

## Economy rules (server-side only)

- All credit changes go through `changeBalance()` in `server/core.js`, inside a SQLite transaction, and write a row
  to `transactions` with the balance after the change. Balances have `CHECK (credits >= 0)`.
- Case opening: price is read from the case row; the reward is drawn on the server with `crypto.randomInt` weighted
  by `case_pool.weight`; the item is added to `inventory` in the same transaction as the balance deduction.
- Market: buying locks the listing row conditionally (`UPDATE listings SET status='sold' ... WHERE status='active'`),
  transfers credits and ownership in one transaction. `listings.inventory_id` has a partial unique index for active rows.
- Bot: sell price = `base_value * bot_multipliers[rarity]` (rounded); the item is removed from the seller and the
  bot stock row stores offer and sale price (`offer * bot_resale_markup`).
- Trades: items are marked `is_locked = 1` while a trade is open. Completion requires both `sender_confirmed` and
  `receiver_confirmed`, validates ownership again, swaps ownership, unlocks items and writes history, all in one transaction.
- Expired trades are cancelled by an interval (15 s) and their items unlocked.

## Database schema

See `../database/README.md` and `../database/schema.sql`. Key constraints: unique username and email (case-insensitive),
unique `admin_code`, `CHECK (credits >= 0)`, role check, partial unique index on active listings, atomic transactions.

## Security model

- Passwords: bcrypt (cost 10). Never returned by any endpoint.
- Sessions: JWT signed with `JWT_SECRET` (or `backend/data/.jwt-secret`), stored in the httpOnly `mirsa_token` cookie
  (SameSite=Lax, Secure when `COOKIE_SECURE=1`), 7 days.
- CSRF: every POST/PUT/PATCH/DELETE under `/api` must send `x-requested-with: mirsa`; CORS is not enabled.
- RBAC: `requireAuth` for player routes, `requireAdmin` for all `/api/admin/*` routes.
- Validation: zod schemas on bodies; query params clamped; `likePattern()` escapes `%`, `_`, `\` for LIKE searches.
- Rate limits: broad API limit, login/register limits, message limits, opening limits, listing limits.
- XSS: React escapes output; CSP `script-src 'self'`; `img-src` allows self, data, blob and https images.
- Uploads: raw image body (PNG/JPEG/WebP, max 2 MB), content type and magic bytes checked, stored with generated names
  in `backend/data/uploads/items/`, served read-only; SVG uploads are rejected. Model URLs are local-only.
- Audit: `adminLog()` writes every admin action to `admin_logs`; logins are recorded in `login_attempts`.
