// One-off helper: downloads the item pictures listed in backend/server/cs-items.json
// and stores small local WebP copies in frontend/public/items/<n>.webp (n = 1-based entry index).
// Usage: node scripts/fetch-item-images.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const list = JSON.parse(fs.readFileSync(path.join(root, 'backend/server/cs-items.json'), 'utf8'));
const outDir = path.join(root, 'frontend/public/items');
const tmpDir = path.join(root, '.tmp-items');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(tmpDir, { recursive: true });

let done = 0;
let failed = 0;

async function one(entry, i) {
  const target = path.join(outDir, `${i + 1}.webp`);
  if (fs.existsSync(target)) { done++; return; }
  const raw = path.join(tmpDir, `${i + 1}.img`);
  try {
    const res = await fetch(entry.img);
    if (!res.ok) throw new Error(String(res.status));
    fs.writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-vf', 'scale=320:-1:flags=lanczos',
      '-quality', '82', target], { stdio: 'inherit' });
    fs.rmSync(raw, { force: true });
    done++;
  } catch (e) {
    failed++;
    console.error('failed', i + 1, entry.name, e.message);
  }
  if ((done + failed) % 50 === 0) console.log('progress', done + failed, '/', list.length);
}

const WORKERS = 12;
let cursor = 0;
await Promise.all(Array.from({ length: WORKERS }).map(async () => {
  while (cursor < list.length) {
    const i = cursor++;
    await one(list[i], i);
  }
}));
fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(`done=${done} failed=${failed} total=${list.length}`);
