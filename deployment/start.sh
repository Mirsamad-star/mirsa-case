#!/usr/bin/env sh
# Production start script: install if needed, build, then start.
set -e
cd "$(dirname "$0")/.."

if [ ! -d backend/node_modules ] || [ ! -d frontend/node_modules ]; then
  npm run install:all
fi
[ -f backend/.env ] || { echo "backend/.env is missing. Copy .env.example to backend/.env and set ADMIN_PASSWORD."; exit 1; }
npm run build
exec npm start
