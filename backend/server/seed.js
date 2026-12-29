import 'dotenv/config';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { db, get, run, tx, getSetting, setSetting } from './db.js';
import {
  CASE_DEFS, RARITY_INFO, CONDITIONS, DEFAULT_SETTINGS, ACHIEVEMENTS,
} from './constants.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BASES = {
  rifle: ['Vandal-7', 'MK-47', 'Falcon AR', 'Tempest X', 'Raptor 15', 'Nova Carbine', 'Aegis-8', 'Titan AK', 'Spitfire M4', 'Onyx-9'],
  pistol: ['Viper P9', 'Hornet .45', 'Sable-18', 'Talon P250', 'Cobra Deagle', 'Wasp-9', 'Raven R8', 'Ember 57', 'Dusk P2000', 'Jackal-10'],
  sniper: ['Longshot XR', 'Phantom AWM', 'Hawkeye .50', 'Sentinel SR', 'Titan Scout', 'Eclipse 700', 'Wraith SSG', 'Marksman M40', 'Vortex AX', 'Frostline DSR'],
  smg: ['Striker MP', 'Hornet SMG', 'Vector-X', 'Buzzer P90', 'Talon MAC', 'Rush UMP', 'Spark MP7', 'Cyclone-9', 'Micro Fang', 'Zephyr SMG'],
  shotgun: ['Breacher 12', 'Mastiff SG', 'Riot 12', 'Bulldog Auto', 'Thunder 870', 'Quake-12', 'Sweeper XM', 'Ravager 590', 'Pulverizer', 'Gale-16'],
  knife: ['MIRSA Karambit', 'Fang Dagger', 'Talon Blade', 'Nomad Bowie', 'Stiletto-X', 'Kukri Prime', 'Mako Bayonet', 'Phantom Tanto', 'Apex Hunter', 'Obsidian Cleaver'],
  glove: ['Tactical Grips', 'Carbon Wraps', 'Aurora Leathers', 'Nightfall Hands', 'Nebula Gloves', 'Ember Palm', 'Radiant Mitts', 'Vanguard Ops', 'Spectral Wraps', 'Frostbite Grips'],
  sticker: ['Crown Holo', 'Dragon Foil', 'Neon Skull', 'MIRSA Crest', 'Golden Star', 'Cyber Fang', 'Lucky Ace', 'Flame Wing', 'Ice Sigil', 'Thunder Bolt'],
  collectible: ['Founder Coin', 'Champions Cup', 'Trophy Case', 'Pixel Idol', 'Mythic Shard', 'Neon Relic', 'Space Capsule', 'Golden Key', 'Crystal Core', 'Obsidian Totem'],
  other: ['Name Tag', 'Music Kit', 'Graffiti Pod', 'Emote Pack', 'Keychain Charm', 'Patch Kit', 'Spray Can', 'Agent Card', 'Loading Frame', 'Banner Sigil'],
};

const THEMES = [
  { name: 'Aurora', collection: 'Starter Series', colors: ['#38bdf8', '#818cf8', '#22d3ee', '#60a5fa', '#a78bfa', '#2dd4bf', '#f472b6', '#fb7185', '#93c5fd', '#c4b5fd'] },
  { name: 'Ember', collection: 'Industrial Works', colors: ['#f97316', '#fb923c', '#f59e0b', '#ef4444', '#fbbf24', '#fdba74', '#fca5a5', '#fcd34d', '#f87171', '#fed7aa'] },
  { name: 'Void', collection: 'Mil-Spec Ops', colors: ['#6366f1', '#8b5cf6', '#4f46e5', '#7c3aed', '#3b82f6', '#a855f7', '#6366f1', '#818cf8', '#c084fc', '#60a5fa'] },
  { name: 'Royal', collection: 'Restricted Arsenal', colors: ['#eab308', '#a855f7', '#ec4899', '#f43f5e', '#d946ef', '#f59e0b', '#8b5cf6', '#e879f9', '#fb7185', '#facc15'] },
  { name: 'Celestial', collection: 'Classified Vault', colors: ['#fde047', '#f0abfc', '#67e8f9', '#fda4af', '#fef08a', '#e879f9', '#a5f3fc', '#f9a8d4', '#fde68a', '#c4b5fd'] },
];

// Rarity layout per theme tier (10 items each) => 12 consumer, 12 industrial, 10 milspec,
// 8 restricted, 5 classified, 2 covert, 1 special per category = 50 items x 10 categories = 500.
const LAYOUT = [
  Array(10).fill('consumer'),
  ['consumer', 'consumer', ...Array(8).fill('industrial')],
  [...Array(4).fill('industrial'), ...Array(6).fill('milspec')],
  [...Array(4).fill('milspec'), ...Array(6).fill('restricted')],
  ['restricted', 'restricted', ...Array(5).fill('classified'), 'covert', 'covert', 'special'],
];

function pickCondition(rng) {
  const r = rng();
  if (r < 0.2) return CONDITIONS[0];
  if (r < 0.45) return CONDITIONS[1];
  if (r < 0.75) return CONDITIONS[2];
  if (r < 0.9) return CONDITIONS[3];
  return CONDITIONS[4];
}

export function seedGameData({ force = false } = {}) {
  const existing = get('SELECT COUNT(*) AS c FROM items').c;
  if (existing > 0 && !force) return false;
  if (existing > 0 && force) {
    const inv = get('SELECT COUNT(*) AS c FROM inventory').c;
    if (inv > 0) throw new Error('Cannot force re-seed: inventory already has items.');
    db.exec('DELETE FROM case_pool; DELETE FROM cases; DELETE FROM items; DELETE FROM bot_stock; DELETE FROM item_price_history;');
  }

  const rng = mulberry32(20261229);
  const now = Date.now();

  tx(() => {
    // ---- Items ----
    const itemIds = { consumer: [], industrial: [], milspec: [], restricted: [], classified: [], covert: [], special: [] };
    let pattern = 0;
    for (const category of Object.keys(BASES)) {
      for (let ti = 0; ti < THEMES.length; ti++) {
        const theme = THEMES[ti];
        for (let bi = 0; bi < 10; bi++) {
          const rarity = LAYOUT[ti][bi];
          const base = BASES[category][bi];
          const name = `${base} | ${theme.name}`;
          const [lo, hi] = RARITY_INFO[rarity].value;
          let value = lo + (hi - lo) * rng();
          value = Math.max(lo, Math.round(value / 5) * 5);
          const color = theme.colors[bi];
          const quality = pickCondition(rng);
          pattern = (pattern + 1) % 1000;
          const description = `${name} — ${rarity} grade ${category} from the ${theme.collection} collection. Condition: ${quality}.`;
          const res = run(
            `INSERT INTO items(name, category, rarity, quality, collection, description, base_value, color, accent, pattern, is_active, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
            name, category, rarity, quality, theme.collection, description, value, color, RARITY_INFO[rarity].color, pattern, now,
          );
          itemIds[rarity].push({ id: res.lastInsertRowid, value, category });
        }
      }
    }

    // ---- Cases + pools ----
    for (const def of CASE_DEFS) {
      // Build pool and compute expected value first.
      const pool = [];
      for (const [rarity, pct] of Object.entries(def.dist)) {
        let candidates = itemIds[rarity];
        if (def.filter) candidates = candidates.filter((c) => def.filter.includes(c.category));
        // deterministic shuffle
        candidates = candidates.map((c) => ({ c, k: rng() })).sort((a, b) => a.k - b.k).map((x) => x.c);
        let count = pct >= 20 ? 6 : pct >= 5 ? 5 : pct >= 1 ? 4 : 2;
        count = Math.min(count, candidates.length);
        const chosen = candidates.slice(0, count);
        const totalWeight = Math.round(pct * 10000);
        const per = Math.max(1, Math.floor(totalWeight / chosen.length));
        for (const c of chosen) pool.push({ item_id: c.id, weight: per, value: c.value });
      }
      const totalWeight = pool.reduce((s, p) => s + p.weight, 0);
      const ev = pool.reduce((s, p) => s + (p.weight / totalWeight) * p.value, 0);
      const price = Math.max(50, Math.round(ev / def.rtp / 10) * 10);

      const caseRes = run(
        `INSERT INTO cases(slug, price, sort_order, base_color, glow_color, bg_from, bg_to, animation, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        def.slug, price, def.sort, def.colors.base, def.colors.glow, def.colors.from, def.colors.to, def.animation, now,
      );
      for (const p of pool) {
        run('INSERT INTO case_pool(case_id, item_id, weight) VALUES (?, ?, ?)', caseRes.lastInsertRowid, p.item_id, p.weight);
      }
      console.log(`[seed] case ${def.slug}: price=${price} pool=${pool.length} EV=${ev.toFixed(1)} RTP=${(ev / price * 100).toFixed(1)}%`);
    }

    // ---- Achievements ----
    ACHIEVEMENTS.forEach((a, i) => {
      run('INSERT OR IGNORE INTO achievements(code, icon, xp_reward, sort_order) VALUES (?, ?, ?, ?)', a.code, a.icon, a.xp, i + 1);
    });
  });

  // ---- Settings ----
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    if (getSetting(k) == null) setSetting(k, v);
  }
  return true;
}

// Makes sure one administrator account always exists and that its password matches
// backend/.env, so the admin panel can always be reached. ADMIN_SYNC_PASSWORD=0 keeps
// a password that was changed later inside the site.
export async function ensureAdmin() {
  const username = (process.env.ADMIN_USERNAME || 'Mirsamad').trim();
  const adminId = (process.env.ADMIN_ID || '90053555858').trim();
  const email = (process.env.ADMIN_EMAIL || 'sunnatmirzaliyev98@gmail.com').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const sync = process.env.ADMIN_SYNC_PASSWORD !== '0';
  const now = Date.now();
  const initial = Number(getSetting('initial_balance', '200'));

  // 1. An existing administrator wins. 2. Otherwise take the account that uses the
  // configured username or administrator ID and promote it to administrator.
  const existing = get("SELECT * FROM users WHERE role = 'admin' ORDER BY id LIMIT 1",)
    || get('SELECT * FROM users WHERE username = ? COLLATE NOCASE OR admin_code = ? OR email = ? COLLATE NOCASE LIMIT 1', username, adminId, email);

  if (!existing) {
    if (!password) {
      console.warn('[seed] ADMIN_PASSWORD is not set. Set it in .env to create the administrator account.');
      return;
    }
    const hash = await bcrypt.hash(password, 10);
    tx(() => {
      const res = run(
        `INSERT INTO users(username, email, password_hash, role, admin_code, avatar, avatar_bg, email_verified, created_at)
         VALUES (?, ?, ?, 'admin', ?, 'a1', 'gold', 1, ?)`,
        username, email, hash, adminId, now,
      );
      run('INSERT INTO balances(user_id, credits, updated_at) VALUES (?, ?, ?)', res.lastInsertRowid, initial, now);
      run(`INSERT INTO transactions(user_id, type, amount, balance_after, ref, meta, created_at) VALUES (?, 'initial', ?, ?, 'welcome', '{}', ?)`, res.lastInsertRowid, initial, initial, now);
    });
    console.log(`[seed] created administrator "${username}" (login ID ${adminId})`);
    return;
  }

  const sets = ['role = ?, is_suspended = 0'];
  const params = ['admin'];
  if (!existing.admin_code) { sets.push('admin_code = ?'); params.push(adminId); }
  // Keep the administrator email equal to ADMIN_EMAIL at every start.
  const emailOwner = get('SELECT id FROM users WHERE email = ? COLLATE NOCASE AND id != ?', email, existing.id);
  if (!email || emailOwner) {
    console.warn('[seed] ADMIN_EMAIL is empty or already used by another account; the administrator email was not changed.');
  } else if ((existing.email || '').toLowerCase() !== email) {
    sets.push('email = ?');
    params.push(email);
    console.log('[seed] administrator email synced from ADMIN_EMAIL');
  }
  if (existing.role !== 'admin') console.log(`[seed] promoted "${existing.username}" to administrator`);

  if (password) {
    const same = await bcrypt.compare(password, existing.password_hash);
    if (!same) {
      if (sync) {
        sets.push('password_hash = ?');
        params.push(await bcrypt.hash(password, 10));
        console.log('[seed] administrator password synced from ADMIN_PASSWORD');
      } else {
        console.warn('[seed] administrator password differs from ADMIN_PASSWORD (ADMIN_SYNC_PASSWORD=0, left unchanged)');
      }
    }
  } else {
    console.warn('[seed] ADMIN_PASSWORD is not set. The administrator account keeps its current password.');
  }

  try {
    run(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, ...params, existing.id);
  } catch (e) {
    // The administrator ID may already belong to another account; keep the role change.
    console.warn('[seed] could not fully update the administrator account:', e.message);
    run("UPDATE users SET role = 'admin', is_suspended = 0 WHERE id = ?", existing.id);
  }
}

export async function seedIfNeeded() {
  seedGameData();
  applyCsSkins();
  await ensureAdmin();
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const force = process.argv.includes('--force');
  const created = seedGameData({ force });
  await ensureAdmin();
  console.log(created ? '[seed] done' : '[seed] game data already present, skipped');
}

function applyCsSkins() {
  const list = JSON.parse(fs.readFileSync(new URL('./cs-items.json', import.meta.url), 'utf8'));
  // The pictures are bundled with the frontend (frontend/public/items/<n>.webp), so the site
  // never depends on an outside image host. <n> is the 1-based position in cs-items.json.
  tx(() => {
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      run('UPDATE items SET name = ?, image_url = ?, description = replace(description, ?, ?) WHERE name = ?',
        m.name, `/items/${i + 1}.webp`, m.old, m.name, m.old);
    }
  });
}
