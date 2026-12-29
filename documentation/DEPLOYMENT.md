# Deployment

## Single-server deployment (recommended)

One Node process serves the API, WebSocket and the built frontend.

```bash
# on the server, in /opt/mirsa/MIRSA_CASE
npm run install:all
cp .env.example backend/.env        # set ADMIN_PASSWORD, JWT_SECRET, NODE_ENV=production, EXPOSE_DEV_TOKENS=0
npm run build
sudo cp deployment/mirsa-case.service /etc/systemd/system/mirsa-case.service   # adjust paths and User
sudo systemctl daemon-reload && sudo systemctl enable --now mirsa-case
```

Put nginx in front for HTTPS and WebSocket upgrade: see `deployment/nginx.conf` and
`deployment/README.md`. When HTTPS is enabled, set `COOKIE_SECURE=1` in `backend/.env`.

## What to back up

- `backend/data/mirsa.db` (SQLite database, WAL files included: stop the service or use `sqlite3 .backup`)
- `backend/data/uploads/` (uploaded item images)
- `backend/data/.jwt-secret` (only when `JWT_SECRET` is empty) and `backend/.env`

## Notes

- Set a fixed `JWT_SECRET` (32+ random characters) in production so sessions survive restarts and secret rotation is
  under your control.
- Set `EXPOSE_DEV_TOKENS=0` in production: verification and reset tokens will no longer be returned by the API.
  A mail provider is not included in this package.
- The in-process rate limiter and presence map assume one process. For several instances, add a shared store (Redis)
  and sticky WebSocket sessions, or run the instances behind a single process.
- Port `3001` is used by default; change `PORT` in `backend/.env`.
- Run as a non-root user; the user needs write access to `backend/data/`.
