# API reference

Base URL: `http://localhost:3001`. All responses are JSON. Errors: `{ "error": "CODE", ...extra }`.
Error codes are translated in the UI (`frontend/src/i18n/*.ts`, keys `errors.<CODE>`).

Conventions:
- Auth: httpOnly cookie `mirsa_token` set by login/register.
- State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) must send `x-requested-with: mirsa`.
- Request bodies are JSON (exception: image upload, see Catalog).
- Pagination: `?page=1&limit=24`. Lists return `{ items, total, page, limit }`.

## Auth - /api/auth

| Method | Path | Notes |
|---|---|---|
| POST | /register | `{username, email, password}`. Returns `{user, devVerifyToken?}`. |
| POST | /login | `{identifier (username / email / admin ID), password}`. Returns `{user}`. |
| POST | /logout | Clears the cookie. |
| GET | /me | Current user or `{user: null}`. |
| PATCH | /profile | `{avatar?, avatarBg?, bio?, quality?, sound?}` |
| POST | /change-password | `{currentPassword, newPassword}` |
| POST | /forgot-password | `{email}`. Returns `{devToken?}` when `EXPOSE_DEV_TOKENS=1`. |
| POST | /reset-password | `{token, password}` |
| POST | /verify-email | `{token}` |
| POST | /resend-verification | Returns `{devVerifyToken?}` |
| POST | /tutorial-complete | Marks the tutorial as finished. |

## Economy

| Method | Path | Notes |
|---|---|---|
| GET | /api/economy/overview | Credits, daily bonus state, streak. |
| POST | /api/daily/claim | Claims today's bonus. |
| GET | /api/daily/history | Daily bonus history. |
| GET | /api/missions | Daily missions with progress and claim state. |
| POST | /api/missions/:code/claim | Claims a finished mission. |
| GET | /api/achievements?userId= | Achievement list with unlock state. |
| GET | /api/transactions | Transaction history (paginated). |
| GET | /api/announcements | Active announcements (localized title/body). |
| GET | /api/public/stats | Public counters. |
| GET | /api/public/drops | Latest public drops. |

## Cases and catalog

| Method | Path | Notes |
|---|---|---|
| GET | /api/cases | Active cases with pool size and highlights. |
| GET | /api/cases/:slug | Case, pool with probabilities, rarity summary. |
| POST | /api/cases/:slug/open | Server-side weighted draw. Returns item, balance, xp. |
| GET | /api/cases/openings/mine | Opening history. |
| GET | /api/items | Public catalog: `q, category, rarity, sort, page, limit` (max 60). |
| GET | /api/items/:id | Item detail, stats, price history, `ownedInventoryId`. |

All item objects include `imageUrl` and `modelUrl` (may be `null`), `color`, `accent`, `rarity`, `quality`, `baseValue`.

## Inventory

| Method | Path | Notes |
|---|---|---|
| GET | /api/inventory | Own items: `q, category, rarity, favorite=1, sort, page, limit`. Each row has `locked`, `listed`, `favorite`. |
| GET | /api/inventory/:id | Item detail + history. |
| POST | /api/inventory/:id/favorite | Toggles favourite. |

## Marketplace and bot

| Method | Path | Notes |
|---|---|---|
| GET | /api/market/listings | Active listings: `q, category, rarity, sort, page, limit`. |
| GET | /api/market/stats | Min / max / active / sold-24h. |
| GET | /api/market/item/:itemId/history | Price history of an item. |
| POST | /api/market/list | `{inventoryId, price}`. Price range enforced by settings. |
| DELETE | /api/market/listings/:id | Cancel an own listing. |
| POST | /api/market/listings/:id/buy | Buy with virtual credits. |
| GET | /api/market/mine | Own active listings, sales, purchases. |
| GET | /api/bot/info | Bot multipliers and formulas. |
| GET | /api/bot/stock | Bot stock for sale. |
| POST | /api/bot/stock/:id/buy | Buy from bot stock. |
| POST | /api/bot/sell | `{inventoryId}`. Sell an item to the bot. |
| GET | /api/bot/history | Bot sales / purchases. |

## Trades

| Method | Path | Notes |
|---|---|---|
| GET | /api/trades | Own trades grouped: incoming, outgoing, history. |
| POST | /api/trades | `{receiverId}`. Creates a pending request. |
| GET | /api/trades/:id | Trade with items and confirmation state. |
| POST | /api/trades/:id/accept, /decline | Receiver accepts or declines a pending request. |
| POST | /api/trades/:id/items | `{inventoryId}`. Add an own item (locks it). |
| DELETE | /api/trades/:id/items/:tradeItemId | Remove an item (unlocks it). |
| POST | /api/trades/:id/confirm | Confirm the current offer. Both sides must confirm. |
| POST | /api/trades/:id/cancel | Cancel an open trade. |

## Social

| Method | Path | Notes |
|---|---|---|
| GET | /api/leaderboard?period=daily\|weekly\|monthly\|all&limit=100 | Top 100 with `me`. |
| GET | /api/users/search?q= | Search users (`relation` included). |
| GET | /api/users/:id | Public profile, stats, rarity counts, showcase, listings, relation. |
| POST | /api/users/:id/block, DELETE /api/users/:id/block | Block / unblock. |
| GET | /api/friends | Friends, incoming and outgoing requests, blocked users. |
| POST | /api/friends/request | `{userId}` |
| POST | /api/friends/requests/:id/accept, /decline | Answer a request. |
| DELETE | /api/friends/:userId | Remove a friend. |
| GET | /api/chat/conversations | Conversation list with unread counts. |
| GET | /api/chat/:userId/messages?before=&limit= | Messages with a friend (paginated backwards). |
| POST | /api/chat/:userId/messages | `{body}` (max 500 chars, friends only, moderation checks). |
| POST | /api/chat/:userId/typing | Typing indicator over WebSocket. |
| GET | /api/notifications | `{items, unread, total}`. |
| POST | /api/notifications/:id/read, /api/notifications/read-all | Mark read. |
| POST | /api/reports | `{targetUserId, reason, details}`. |

## WebSocket - /ws

Connect with the session cookie. Server events: `presence`, `chat:message`, `chat:read`, `chat:typing`, `trade:update`,
`market:new`, `market:removed`, `market:sold`, `bot:stock`, `friends:update`, `global:drop`, `announcement:new`,
`notification`, `balance`. The client sends `ping` to keep the connection alive.

## Admin - /api/admin (requireAdmin)

| Area | Method | Path |
|---|---|---|
| Dashboard | GET | /stats |
| Users | GET | /users?q=&filter=all\|active\|suspended\|admin |
| | GET | /users/:id |
| | POST | /users/:id/balance `{amount, note}` |
| | POST | /users/:id/suspend `{suspend, reason}` |
| | POST | /users/:id/role `{role}` |
| Cases | GET | /cases |
| | POST | /cases `{slug, price, glowColor, baseColor, animation, sortOrder}` |
| | PATCH | /cases/:id `{price?, isActive?, sortOrder?, glowColor?, baseColor?, animation?}` |
| | DELETE | /cases/:id (deactivates when openings exist) |
| | GET | /cases/:id/pool |
| | PUT | /cases/:id/pool `{items:[{itemId, weight}]}` (1..60 items) |
| Items | GET | /items?q=&category=&rarity= |
| | POST | /items `{name, category, rarity, quality, collection, description, baseValue, color}` |
| | PATCH | /items/:id `{name?, baseValue?, quality?, description?, isActive?, imageUrl?, modelUrl?}` |
| | DELETE | /items/:id (deactivates when referenced) |
| Catalog | GET | /catalog/health |
| | GET | /catalog/export |
| | POST | /catalog/import `{items:[...], updateExisting?, dryRun?}` |
| | POST | /items/:id/image (raw body, `Content-Type: image/png\|image/jpeg\|image/webp`, max 2 MB) |
| | DELETE | /items/:id/image |
| Market | GET | /listings?status=active\|sold\|cancelled |
| | DELETE | /listings/:id (admin cancel) |
| Reports | GET | /reports?status=open\|resolved\|dismissed |
| | POST | /reports/:id/resolve `{status, note}` |
| Advertisements (public) | GET | /advertisements/active (latest published, started, not ended campaign) |
| Advertisements (admin) | GET, POST | /admin/advertisements `{title, headline, description?, bannerUrl?, bannerMobileUrl?, startsAt, endsAt, currency, prizes:[{position, enabled, amount}], prizeMessage?, status}` |
| | POST | /admin/advertisements/banner (raw body, `Content-Type: image/png\|image/jpeg\|image/webp`, max 5 MB) |
| | GET, PATCH, DELETE | /admin/advertisements/:id (PATCH accepts the fields above and/or `{status}`) |
| Announcements | GET, POST | /announcements `{title:{uz,ru,en}, body:{uz,ru,en}, active}` |
| | PATCH, DELETE | /announcements/:id |
| Settings | GET, PATCH | /settings |
| Logs | GET | /logs |
| Security | GET | /security |
| Bot stock | GET | /bot-stock |
