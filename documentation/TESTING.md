# Testing

## Automated tests

Both test scripts need a running server and `backend/.env` with `ADMIN_PASSWORD`.

```bash
npm run test:smoke      # backend/scripts/smoke.mjs - 70 API checks
npm run test:catalog    # backend/scripts/test-catalog.mjs - 25 catalog checks
npm run typecheck       # TypeScript check of the frontend
```

### smoke.mjs (70 checks)

Covers: health, public stats, registration, login, CSRF rejection, daily bonus, missions, achievements,
transactions, case list and probabilities, case opening (balance, inventory, XP), insufficient credits,
inventory listing / filters, favourite toggle, market listing / buy / cancel, price range validation,
bot sell / buy, trade request / items / locks / confirm / complete, friends, chat send and moderation,
notifications, leaderboard, admin stats, user search, balance adjust, suspend / reactivate, role change,
cases / items / pool editor, listings, reports, announcements, settings, admin logs, security log, logout.

### test-catalog.mjs (25 checks)

Covers: catalog health, export (format + image fields), dry-run import (in-file duplicate, existing duplicate,
invalid category, bad image URL, external model URL), real import, duplicate skip on re-import,
broken local image detection, PNG upload (magic bytes), served upload, public item exposes `imageUrl`,
invalid image bytes rejected, SVG upload rejected, URL scheme validation on PATCH, image removal (file deleted),
item deletion, and clean health after cleanup.

## What was verified in the build environment

- `npx tsc --noEmit` - passes.
- `npm run build` (Vite) - passes.
- `node scripts/smoke.mjs` - 70 passed, 0 failed.
- `node scripts/test-catalog.mjs` - 25 passed, 0 failed.
- Browser checks with the built frontend served by the backend: landing page (3D canvas renders, default language uz),
  registration form, dashboard, inventory, case detail with probabilities, case opening (result stored in the database
  and shown in inventory), tutorial steps, deep links after reload.
- Packaged installation test: fresh extraction of this ZIP, `npm run install:all`, `npm run build`, server start on a
  test port, `/api/health`, landing page fetch, then both test scripts. See the delivery report.

## Not verified / known limits

- No real SMTP mail: verification and reset tokens are returned by the API when `EXPOSE_DEV_TOKENS=1`.
- Only tested in Node 24 and in current Chromium-based browser. Other browsers were not tested manually.
- WebSocket flows were verified through the API tests and the client code connects, but heavy real-time scenarios
  (two browsers chatting) were not run as an automated browser test.
- Mobile layout was built responsively but was not checked on physical devices.
- The real-CS2-image catalog cannot be shipped: no licensed images are available here. The catalog manager, upload and
  URL import are tested; the seeded 500 items use original procedural artwork.
