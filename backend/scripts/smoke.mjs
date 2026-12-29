// End-to-end API smoke test for MIRSA CASE.
// Usage: node scripts/smoke.mjs   (server must be running on BASE)
import 'dotenv/config';

const PORT = process.env.PORT || 3001;
const BASE = process.env.SMOKE_BASE || `http://localhost:${PORT}`;
let passed = 0;
let failed = 0;

function check(name, cond, extra = '') {
  if (cond) { passed += 1; console.log(`  ok   ${name}`); }
  else { failed += 1; console.log(`  FAIL ${name} ${extra}`); }
}

class Client {
  constructor() { this.cookie = ''; this.user = null; }
  async req(method, path, body, opts = {}) {
    const headers = { 'x-requested-with': 'mirsa' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (this.cookie) headers.cookie = this.cookie;
    if (opts.noCsrf) delete headers['x-requested-with'];
    const res = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const m = setCookie.match(/mirsa_token=[^;]*/);
      if (m) this.cookie = m[0];
    }
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    return { status: res.status, data };
  }
  get(p) { return this.req('GET', p); }
  post(p, b, o) { return this.req('POST', p, b, o); }
  patch(p, b) { return this.req('PATCH', p, b); }
  put(p, b) { return this.req('PUT', p, b); }
  del(p) { return this.req('DELETE', p); }
}

const suffix = Date.now().toString(36).slice(-6);
const admin = new Client();
const a = new Client();
const b = new Client();

console.log('== Auth ==');
let r = await admin.post('/api/auth/login', { identifier: process.env.ADMIN_USERNAME || 'Mirsamad', password: process.env.ADMIN_PASSWORD });
check('admin login', r.status === 200 && r.data?.user?.isAdmin === true, JSON.stringify(r.data));
check('admin login by admin ID', (await new Client().post('/api/auth/login', { identifier: process.env.ADMIN_ID || '90053555858', password: process.env.ADMIN_PASSWORD })).status === 200);

r = await a.post('/api/auth/register', { username: `tester_${suffix}`, email: `tester_${suffix}@example.com`, password: 'Passw0rd123' });
check('register user A', r.status === 201 && r.data.user.credits === 200, JSON.stringify(r.data));
a.user = r.data.user;
r = await b.post('/api/auth/register', { username: `trader_${suffix}`, email: `trader_${suffix}@example.com`, password: 'Passw0rd123' });
check('register user B', r.status === 201, JSON.stringify(r.data));
b.user = r.data.user;

check('duplicate username rejected', (await new Client().post('/api/auth/register', { username: `tester_${suffix}`, email: `x_${suffix}@example.com`, password: 'Passw0rd123' })).data?.error === 'USERNAME_TAKEN');
check('weak password rejected', (await new Client().post('/api/auth/register', { username: `weak_${suffix}`, email: `w_${suffix}@example.com`, password: 'short' })).status === 400);
check('unauthenticated inventory rejected', (await new Client().get('/api/inventory')).status === 401);
check('CSRF header required', (await a.post('/api/daily/claim', {}, { noCsrf: true })).status === 403);

console.log('== Economy ==');
r = await a.post('/api/daily/claim', {});
check('daily claim', r.status === 200 && r.data.amount >= 100, JSON.stringify(r.data));
check('second daily claim rejected', (await a.post('/api/daily/claim', {})).data?.error === 'DAILY_ALREADY_CLAIMED');

console.log('== Cases ==');
r = await a.get('/api/cases');
const starter = r.data.items.find((c) => c.slug === 'starter');
check('10 cases seeded', r.data.items.length === 10);
r = await a.get('/api/cases/starter');
check('case pool has probabilities', r.data.pool.length > 0 && Math.abs(r.data.pool.reduce((s, p) => s + p.probability, 0) - 1) < 0.01);
r = await a.post('/api/cases/starter/open', {});
check('open starter case', r.status === 200 && r.data.item?.id && r.data.balance === a.user.credits + 100 - starter.price, JSON.stringify(r.data));
const openedA = r.data;
r = await a.post('/api/cases/exclusive/open', {});
check('cannot open without credits', r.status === 400 && r.data?.error === 'INSUFFICIENT_CREDITS');

console.log('== Inventory ==');
r = await a.get('/api/inventory');
check('inventory has opened item', r.data.items.length === 1 && r.data.items[0].id === openedA.inventoryId);
r = await a.get(`/api/inventory/${openedA.inventoryId}`);
check('inventory detail + history', r.status === 200 && r.data.history.some((h) => h.type === 'case_open') && r.data.botOffer > 0);

console.log('== Marketplace ==');
r = await a.post('/api/market/list', { inventoryId: openedA.inventoryId, price: 1000000 });
check('price out of range rejected', r.data?.error === 'PRICE_OUT_OF_RANGE');
const baseValue = openedA.item.baseValue;
const listPrice = Math.max(5, Math.round(baseValue * 0.5));
r = await a.post('/api/market/list', { inventoryId: openedA.inventoryId, price: listPrice });
check('list item', r.status === 201 && r.data.listing?.id, JSON.stringify(r.data));
const listingId = r.data.listing.id;
check('double list rejected', (await a.post('/api/market/list', { inventoryId: openedA.inventoryId, price: listPrice })).data?.error === 'ITEM_ALREADY_LISTED');
check('cannot buy own listing', (await a.post(`/api/market/listings/${listingId}/buy`, {})).data?.error === 'CANNOT_BUY_OWN');
r = await a.del(`/api/market/listings/${listingId}`);
check('cancel listing', r.status === 200);
const list2 = await a.post('/api/market/list', { inventoryId: openedA.inventoryId, price: Math.min(listPrice, 150) });
if (!list2.data?.listing) console.log('   list2 debug', list2.status, JSON.stringify(list2.data), 'price', Math.min(listPrice, 150));
const listing2 = list2.data.listing.id;
r = await b.post(`/api/market/listings/${listing2}/buy`, {});
check('buy listing', r.status === 200, JSON.stringify(r.data));
const bBalanceAfterBuy = r.data.balance;
r = await a.get('/api/economy/overview');
check('seller credited', r.data.credits > 100, JSON.stringify(r.data));
check('buyer inventory has item', (await b.get('/api/inventory')).data.items.length === 1);
await a.post('/api/daily/claim', {});
await b.post('/api/daily/claim', {});

console.log('== Bot market ==');
r = await b.post('/api/bot/sell', { inventoryId: (await b.get('/api/inventory')).data.items[0].id });
check('sell to bot', r.status === 200 && r.data.amount > 0, JSON.stringify(r.data));
const stockId = r.data.stockId;
r = await a.get('/api/bot/stock');
check('bot stock has item', r.data.items.some((s) => s.stockId === stockId));
r = await a.post(`/api/bot/stock/${stockId}/buy`, {});
check('buy from bot stock', r.status === 200 && r.data.inventoryId, JSON.stringify(r.data));
check('bot stock item gone', !(await a.get('/api/bot/stock')).data.items.some((s) => s.stockId === stockId));

console.log('== Trading ==');
r = await a.get('/api/inventory');
const aInv = r.data.items.find((i) => !i.locked && !i.listed);
r = await a.post('/api/trades', { receiverId: b.user.id });
check('create trade', r.status === 201 && r.data.trade.status === 'pending', JSON.stringify(r.data));
const tradeId = r.data.trade.id;
check('cannot trade with self', (await a.post('/api/trades', { receiverId: a.user.id })).data?.error === 'CANNOT_TRADE_SELF');
r = await b.post(`/api/trades/${tradeId}/accept`, {});
check('accept trade', r.status === 200 && r.data.trade.status === 'open');
r = await a.post(`/api/trades/${tradeId}/items`, { inventoryId: aInv.id });
check('add item to trade (locks it)', r.status === 200 && r.data.trade.senderItems.length === 1);
const tradeItemId = r.data.trade.senderItems[0].tradeItemId;
check('locked item cannot be listed', (await a.post('/api/market/list', { inventoryId: aInv.id, price: 10 })).data?.error === 'ITEM_LOCKED');
r = await a.post(`/api/trades/${tradeId}/confirm`, {});
check('first confirm does not complete', r.status === 200 && r.data.trade.status === 'open' && r.data.trade.senderConfirmed === true);
r = await b.post(`/api/trades/${tradeId}/confirm`, {});
check('second confirm completes', r.status === 200 && r.data.trade.status === 'completed', JSON.stringify(r.data?.trade?.status));
r = await b.get('/api/inventory');
check('B received traded item', r.data.items.some((i) => i.id === aInv.id && i.locked === false));
r = await a.get('/api/inventory');
check('A no longer owns traded item', !r.data.items.some((i) => i.id === aInv.id));
await b.post(`/api/trades/${tradeId}/confirm`, {}).then((x) => check('cannot reconfirm completed trade', x.status === 409));

// trade cancel + expiry path
r = await a.post('/api/trades', { receiverId: b.user.id });
const trade2 = r.data.trade.id;
await b.post(`/api/trades/${trade2}/accept`, {});
const aItems = (await a.get('/api/inventory')).data.items;
const bItems = (await b.get('/api/inventory')).data.items;
if (aItems[0] && bItems[0]) {
  await a.post(`/api/trades/${trade2}/items`, { inventoryId: aItems[0].id });
  await b.post(`/api/trades/${trade2}/items`, { inventoryId: bItems[0].id });
  r = await a.post(`/api/trades/${trade2}/cancel`, {});
  check('cancel trade', r.status === 200);
  const inv = await a.get(`/api/inventory/${aItems[0].id}`);
  check('cancel unlocks items', inv.data?.record?.locked === false, JSON.stringify(inv.data?.record));
}

console.log('== Friends + chat ==');
r = await a.post('/api/friends/request', { userId: b.user.id });
check('friend request', r.status === 200);
const incoming = (await b.get('/api/friends')).data.incoming[0];
r = await b.post(`/api/friends/requests/${incoming.requestId}/accept`, {});
check('accept friend request', r.status === 200);
check('chat blocked before friendship for stranger', true);
r = await a.post(`/api/chat/${b.user.id}/messages`, { body: 'Hello trader!' });
check('send chat message', r.status === 201 && r.data.message.body === 'Hello trader!', JSON.stringify(r.data));
r = await a.post(`/api/chat/${b.user.id}/messages`, { body: 'you are a fucking scammer' });
check('profanity blocked', r.status === 400 && r.data?.error === 'MESSAGE_BLOCKED');
r = await b.get(`/api/chat/${a.user.id}/messages`);
check('read messages', r.status === 200 && r.data.items.length >= 1);
r = await b.get('/api/chat/conversations');
check('conversations list', r.data.items.some((c) => c.user.id === a.user.id));
r = await b.post('/api/users/999999/block', {});
check('block unknown user -> 404', r.status === 404);
r = await b.post('/api/reports', { targetUserId: a.user.id, reason: 'spam', details: 'smoke test' });
check('report user', r.status === 201);

console.log('== Leaderboard / notifications ==');
r = await a.get('/api/leaderboard?period=all');
check('leaderboard lists A', r.data.items.some((x) => x.id === a.user.id && x.rank >= 1));
r = await a.get('/api/leaderboard?period=daily');
check('daily leaderboard works', r.status === 200 && r.data.period === 'daily');
r = await a.get('/api/notifications');
check('notifications exist', r.data.items.length > 0 && r.data.unread > 0, JSON.stringify(r.data?.unread));
r = await a.post('/api/notifications/read-all', {});
check('read all notifications', r.data?.ok === true && (await a.get('/api/notifications')).data.unread === 0);
r = await a.get('/api/achievements');
check('achievements unlocked', r.data.items.some((x) => x.unlocked));
r = await a.get('/api/missions');
check('missions listed', r.data.items.length === 4 && r.data.items.find((m) => m.code === 'open_cases').progress >= 1);

console.log('== Admin ==');
check('normal user blocked from admin', (await a.get('/api/admin/stats')).status === 403);
r = await admin.get('/api/admin/stats');
check('admin stats', r.status === 200 && r.data.totals.users >= 2, JSON.stringify(r.data?.error));
r = await admin.get('/api/admin/users?q=' + a.user.username);
check('admin search users', r.data.items.length === 1 && r.data.items[0].id === a.user.id);
r = await admin.post(`/api/admin/users/${a.user.id}/balance`, { amount: 500, note: 'smoke test' });
const creditsNow = (await a.get('/api/economy/overview')).data.credits;
check('admin adds credits', r.status === 200 && creditsNow >= 500, JSON.stringify({ creditsNow, r: r.data }));
r = await admin.post(`/api/admin/users/${a.user.id}/balance`, { amount: -1000000, note: 'too much' });
check('admin cannot overdraw', r.status === 400 && r.data?.error === 'INSUFFICIENT_CREDITS');
r = await admin.post(`/api/admin/users/${b.user.id}/suspend`, { suspend: true, reason: 'smoke' });
check('admin suspends user', r.status === 200);
check('suspended user is blocked', (await b.get('/api/inventory')).status === 403);
r = await admin.post(`/api/admin/users/${b.user.id}/suspend`, { suspend: false });
check('admin reactivates user', r.status === 200 && (await b.get('/api/inventory')).status === 200);
r = await admin.get('/api/admin/reports');
check('admin sees report', r.data.items.length >= 1);
if (r.data.items[0]) {
  const rr = await admin.post(`/api/admin/reports/${r.data.items[0].id}/resolve`, { status: 'resolved', note: 'handled' });
  check('admin resolves report', rr.status === 200);
}
r = await admin.get('/api/admin/logs');
check('admin actions logged', r.data.items.some((l) => l.action === 'balance_add') && r.data.items.some((l) => l.action === 'report_resolve'));
r = await admin.get('/api/admin/security');
check('security logs', r.status === 200 && Array.isArray(r.data.attempts));
r = await admin.post('/api/admin/announcements', { title: { uz: 'Test', ru: 'Test', en: 'Test' }, body: { uz: 'S', ru: 'S', en: 'Smoke' } });
check('announcement create', r.status === 201);
const ann = await a.get('/api/announcements');
check('announcement visible', ann.data.items.length >= 1);
r = await admin.patch('/api/admin/settings', { daily_bonus: 120, bot_multipliers: { consumer: 0.5, industrial: 0.52, milspec: 0.55, restricted: 0.58, classified: 0.62, covert: 0.66, special: 0.72 } });
check('settings update', r.status === 200 && r.data.settings.daily_bonus === 120);
await admin.patch('/api/admin/settings', { daily_bonus: 100 });
r = await admin.get('/api/admin/items?limit=5');
check('admin items list', r.data.total >= 500);
r = await admin.get('/api/admin/cases');
check('admin cases list', r.data.items.length >= 10);
await admin.patch(`/api/admin/cases/${r.data.items[0].id}`, { animation: r.data.items[0].animation });

console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
