# Installation

## Requirements

- Node.js 22.5 or newer (Node 24 LTS recommended). The database uses the built-in `node:sqlite` module.
- npm 10 or newer.
- About 600 MB free disk space for dependencies and build output.

## Steps (from the MIRSA_CASE folder)

```bash
npm run install:all                     # installs backend/ and frontend/ dependencies from the lockfiles
cp .env.example backend/.env            # then edit backend/.env
npm run build                           # builds frontend/ into backend/dist
npm start                               # starts API + static frontend on port 3001
```

`backend/.env` essentials:

```
PORT=3001
ADMIN_USERNAME=Mirsamad
ADMIN_ID=90053555858
ADMIN_EMAIL=sunnatmirzaliyev98@gmail.com
ADMIN_PASSWORD=sunnat2026
EXPOSE_DEV_TOKENS=0
COOKIE_SECURE=0
```

The first start does the following automatically:

1. Creates `backend/data/mirsa.db` from the schema in `backend/server/db.js`.
2. Seeds 500 items, 10 cases with pools and prices, settings and achievements.
3. Creates the administrator from `ADMIN_*` variables (the `ADMIN_ID` is stored as `admin_code`).

## Verification checklist

1. `curl http://localhost:3001/api/health` returns `{"ok":true,...}`.
2. Open `http://localhost:3001` - the landing page loads with 3D hero. The default language is Uzbek.
3. Register a user - the dashboard opens with 200 credits and the tutorial appears.
4. Open `/login` and sign in as `sunnatmirzaliyev98@gmail.com` with `ADMIN_PASSWORD`. The admin panel opens automatically.
5. Optional: `npm run test:smoke` and `npm run test:catalog` with the server running (they read `backend/.env`).

## Verify the packaged installation automatically

The ZIP was tested with a clean extraction: `npm run install:all`, `npm run build`, server start on a free port,
`/api/health`, landing page fetch, then `test:smoke` and `test:catalog`. See `TESTING.md`.

## Common problems

| Problem | Fix |
|---|---|
| `SyntaxError` about `node:sqlite` or `DatabaseSync` | Use Node 22.5+ (Node 24 recommended). |
| `ADMIN_PASSWORD` error on first start | Set `ADMIN_PASSWORD` in `backend/.env` (at least 8 characters). |
| Login cookie is not kept over HTTPS | Set `COOKIE_SECURE=1` in `backend/.env`. |
| Port 3001 is in use | Change `PORT` in `backend/.env`; Vite dev proxy targets 3001 by default. |
| Windows line endings or shells | Run the npm scripts in PowerShell or Git Bash; no bash-only steps are required. |
