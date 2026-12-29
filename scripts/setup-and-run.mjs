// One command setup + run: node scripts/setup-and-run.mjs   (or: npm run all)
// 1. copies .env.example to backend/.env when it is missing
// 2. installs backend and frontend packages (only when needed)
// 3. builds the frontend into backend/dist
// 4. starts the server (API + site on one port)
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });

console.log('\n=== MIRSA CASE: setup and run ===\n');

// 1. Node version check (node:sqlite needs 22.5 or newer)
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 5)) {
  console.error(`Node.js ${process.versions.node} is too old. Install Node.js 22.5 or newer from https://nodejs.org`);
  process.exit(1);
}

// 2. Environment file
const envFile = path.join(root, 'backend/.env');
if (!fs.existsSync(envFile)) {
  fs.copyFileSync(path.join(root, '.env.example'), envFile);
  console.log('[setup] backend/.env created from .env.example (admin password: MirsaAdmin2026!)');
} else {
  console.log('[setup] backend/.env found');
}

// 3. Packages
const needInstall = !fs.existsSync(path.join(root, 'backend/node_modules/express'))
  || !fs.existsSync(path.join(root, 'frontend/node_modules/vite'));
if (needInstall) {
  console.log('[setup] installing packages (first run only, about 1-2 minutes)...');
  run('npm run install:all');
} else {
  console.log('[setup] packages already installed');
}

// 4. Frontend build
console.log('[setup] building the site...');
run('npm run build');

// 5. Start
const port = process.env.PORT || '3001';
console.log(`\n[setup] done. Open http://localhost:${port} in your browser.`);
console.log('[setup] admin login: 90053555858  password: see ADMIN_PASSWORD in backend/.env');
console.log('[setup] press Ctrl+C to stop the server\n');
run('npm start');
