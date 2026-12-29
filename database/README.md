# Database

MIRSA CASE uses SQLite through Node's built-in `node:sqlite` module (`DatabaseSync`).
No database server is required.

- File: `backend/data/mirsa.db` (created automatically on first start, WAL mode, foreign keys on)
- Schema source of truth: `backend/server/db.js` (CREATE TABLE IF NOT EXISTS statements plus small ALTER TABLE migrations)
- Schema snapshot: `database/schema.sql` (generated from a live database; for reading and for manual creation)
- Uploaded images: `backend/data/uploads/items/` (not in the database; referenced by `items.image_url`)
- JWT secret (when `JWT_SECRET` is empty): `backend/data/.jwt-secret`

## Main tables

users, balances, transactions, items, cases, case_pool, case_openings, inventory, listings, item_price_history,
bot_stock, trades, trade_items, friendships, friend_requests, blocks, reports, conversations, messages,
notifications, daily_rewards, missions_progress, achievements (definitions in code), user_achievements,
announcements, settings, admin_logs, login_attempts.

## Defaults created by the seed

- 500 items (10 categories x 50, 7 rarities), original names, procedural artwork
- 10 cases with pools and prices derived from pool expected value (target RTP about 90%)
- Settings: initial balance 200, daily bonus 100 (+10 per streak day, max +100), bot multipliers per rarity
- Administrator account from environment variables

## Reset the database

Stop the server, delete `backend/data/mirsa.db*` (and optionally `backend/data/uploads/`), start the server again.
The seed and the administrator account are created again. `npm run seed` re-seeds items and cases while keeping users.
