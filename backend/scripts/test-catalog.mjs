// Catalog manager end-to-end test (needs a running server and ADMIN_PASSWORD in .env).
// Usage: node scripts/test-catalog.mjs [baseUrl]
import 'dotenv/config';

const BASE = process.argv[2] || `http://localhost:${process.env.PORT || 3001}`;
let cookie = '';
let pass = 0; let fail = 0;
function ok(name, cond, extra = '') { if (cond) { pass++; console.log('  ok  ', name); } else { fail++; console.log('  FAIL', name, extra); } }
async function req(method, path, body, headers = {}) {
  const h = { 'x-requested-with': 'mirsa', ...(cookie ? { cookie } : {}), ...headers };
  let payload;
  if (body !== undefined) {
    if (Buffer.isBuffer(body)) { payload = body; }
    else { h['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  }
  const res = await fetch(BASE + path, { method, headers: h, body: payload });
  const setc = res.headers.get('set-cookie');
  if (setc) cookie = setc.split(';')[0];
  const text = await res.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

console.log('Catalog test against', BASE);
if (!process.env.ADMIN_PASSWORD) { console.error('ADMIN_PASSWORD is not set'); process.exit(1); }
let r = await req('POST', '/api/auth/login', { identifier: process.env.ADMIN_USERNAME || 'Mirsamad', password: process.env.ADMIN_PASSWORD });
ok('admin login', r.status === 200 && r.data?.user?.isAdmin, JSON.stringify(r.data));

r = await req('GET', '/api/admin/catalog/health');
ok('health', r.status === 200 && r.data.total >= 500, JSON.stringify(r.data).slice(0, 200));
const h0 = r.data;

r = await req('GET', '/api/admin/catalog/export');
ok('export', r.status === 200 && r.data.format === 'mirsa-catalog' && r.data.items.length === h0.total);
ok('export includes image fields', r.data.items[0] && 'imageUrl' in r.data.items[0] && 'modelUrl' in r.data.items[0]);

// Dry run: duplicate in-file, duplicate existing, invalid category, invalid image URL.
const existing = r.data.items[0];
r = await req('POST', '/api/admin/catalog/import', {
  dryRun: true,
  items: [
    { name: 'QA Sample Skin', category: 'rifle', rarity: 'covert', quality: 'Factory New', baseValue: 4321, color: '#eb4b4b' },
    { name: 'QA Sample Skin', category: 'rifle', rarity: 'covert', quality: 'Factory New', baseValue: 4321, color: '#eb4b4b' },
    { name: existing.name, category: existing.category, rarity: existing.rarity, quality: existing.quality, baseValue: existing.baseValue },
    { name: 'Bad Cat', category: 'tank', rarity: 'covert', baseValue: 10 },
    { name: 'Bad Image', category: 'pistol', rarity: 'milspec', baseValue: 10, imageUrl: 'javascript:alert(1)' },
    { name: 'Bad Model', category: 'pistol', rarity: 'milspec', baseValue: 10, modelUrl: 'https://evil.example/x.glb' },
  ],
});
const rep = r.data?.report;
ok('dry-run status', r.status === 200 && rep?.dryRun === true, JSON.stringify(r.data).slice(0, 200));
ok('dry-run in-file duplicate skipped', rep?.skippedDuplicates.some((d) => d.reason === 'duplicate_in_file'));
ok('dry-run invalid category rejected', rep?.invalid.some((d) => d.issues.includes('category')));
ok('dry-run bad image url reported', rep?.invalidImages.some((d) => d.imageUrl.startsWith('javascript')));
ok('dry-run bad model url dropped', r.data?.report && rep.total === 6, JSON.stringify(rep).slice(0, 300));

// Real import of one item.
r = await req('POST', '/api/admin/catalog/import', { items: [{ name: 'QA Catalog Sample', category: 'rifle', rarity: 'covert', quality: 'Factory New', collection: 'QA', description: 'temp', baseValue: 4321, color: '#eb4b4b', imageUrl: '/uploads/items/missing.png' }] });
ok('import creates item', r.status === 200 && r.data.report.created === 1, JSON.stringify(r.data).slice(0, 300));
ok('health flags broken local image', r.data.health.brokenLocalImages.some((b) => b.name === 'QA Catalog Sample'));
// Second import without updateExisting → duplicate skipped.
r = await req('POST', '/api/admin/catalog/import', { items: [{ name: 'QA Catalog Sample', category: 'rifle', rarity: 'covert', quality: 'Factory New', baseValue: 4321 }] });
ok('re-import skipped as duplicate', r.status === 200 && r.data.report.created === 0 && r.data.report.skippedDuplicates.some((d) => d.reason === 'already_exists'));

r = await req('GET', '/api/admin/items?q=QA Catalog Sample');
const item = r.data?.items?.[0];
ok('find imported item', !!item && item.name === 'QA Catalog Sample');

// Upload 1x1 PNG.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
r = await req('POST', `/api/admin/items/${item.id}/image`, png, { 'content-type': 'image/png' });
ok('upload png', r.status === 200 && /^\/uploads\/items\/item-\d+-[a-f0-9]+\.png$/.test(r.data.imageUrl || ''), JSON.stringify(r.data));
const imgUrl = r.data.imageUrl;

let imgRes = await fetch(BASE + imgUrl);
ok('uploaded image served', imgRes.status === 200 && (imgRes.headers.get('content-type') || '').includes('image/png'));
r = await req('GET', `/api/items/${item.id}`);
ok('public item exposes imageUrl', r.status === 200 && r.data.item.imageUrl === imgUrl, JSON.stringify(r.data.item));

// Fake PNG bytes must be rejected.
r = await req('POST', `/api/admin/items/${item.id}/image`, Buffer.from('not an image at all'), { 'content-type': 'image/png' });
ok('invalid image bytes rejected', r.status === 400 && r.data.error === 'INVALID_IMAGE', JSON.stringify(r.data));
// Unsupported type rejected.
r = await req('POST', `/api/admin/items/${item.id}/image`, Buffer.from('<svg onload=alert(1)>'), { 'content-type': 'image/svg+xml' });
ok('svg upload rejected', r.status >= 400 && r.status < 500, String(r.status));
// Bad URL scheme rejected on PATCH.
r = await req('PATCH', `/api/admin/items/${item.id}`, { imageUrl: 'javascript:alert(1)' });
ok('patch rejects javascript url', r.status === 400, `${r.status} ${JSON.stringify(r.data)}`);
r = await req('PATCH', `/api/admin/items/${item.id}`, { modelUrl: 'https://evil.example/x.glb' });
ok('patch rejects external model url', r.status === 400, `${r.status} ${JSON.stringify(r.data)}`);
r = await req('PATCH', `/api/admin/items/${item.id}`, { imageUrl: 'https://example.com/licensed.png' });
ok('patch accepts https image url', r.status === 200, `${r.status} ${JSON.stringify(r.data)}`);

r = await req('DELETE', `/api/admin/items/${item.id}/image`);
ok('remove image', r.status === 200);
imgRes = await fetch(BASE + imgUrl);
ok('removed image file is gone', imgRes.status === 404, String(imgRes.status));

r = await req('DELETE', `/api/admin/items/${item.id}`);
ok('delete imported item', r.status === 200 && r.data.deleted === true, JSON.stringify(r.data));
r = await req('GET', '/api/admin/catalog/health');
ok('health clean after cleanup', r.status === 200 && r.data.brokenLocalImages.length === 0 && r.data.total === h0.total, JSON.stringify({ t: r.data.total, b: r.data.brokenLocalImages.length }));

await req('POST', '/api/auth/logout');
console.log(`RESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
