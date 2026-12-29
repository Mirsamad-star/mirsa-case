import { get, all, run } from './db.js';
import { isOnline, pushToUser } from './realtime.js';
import { DAILY_MISSIONS } from './constants.js';

export class AppError extends Error {
  constructor(status, code, data) {
    super(code);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export function err(status, code, data) {
  throw new AppError(status, code, data);
}

export const now = () => Date.now();
export const dayStr = (ts = Date.now()) => new Date(ts).toISOString().slice(0, 10);

// ---------- Balance ----------

export function getBalance(userId) {
  const row = get('SELECT credits FROM balances WHERE user_id = ?', userId);
  return row ? row.credits : 0;
}

// Adds (positive) or removes (negative) credits atomically. Must be called inside tx() for economic flows.
export function changeBalance(userId, delta, type, ref = null, meta = {}) {
  const ts = now();
  if (delta < 0) {
    const res = run(
      'UPDATE balances SET credits = credits + ?, updated_at = ? WHERE user_id = ? AND credits >= ?',
      delta, ts, userId, -delta,
    );
    if (res.changes !== 1) err(400, 'INSUFFICIENT_CREDITS');
  } else {
    const res = run('UPDATE balances SET credits = credits + ?, updated_at = ? WHERE user_id = ?', delta, ts, userId);
    if (res.changes !== 1) err(400, 'BALANCE_NOT_FOUND');
  }
  const after = getBalance(userId);
  run(
    'INSERT INTO transactions(user_id, type, amount, balance_after, ref, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    userId, type, delta, after, ref, JSON.stringify(meta), ts,
  );
  return after;
}

// ---------- Notifications ----------

export function notify(userId, type, data = {}) {
  const ts = now();
  const res = run(
    'INSERT INTO notifications(user_id, type, data, created_at) VALUES (?, ?, ?, ?)',
    userId, type, JSON.stringify(data), ts,
  );
  pushToUser(userId, { type: 'notification', notification: { id: res.lastInsertRowid, type, data, createdAt: ts, readAt: null } });
  return res.lastInsertRowid;
}

// ---------- XP / level ----------

export const levelForXp = (xp) => Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1;
export const xpForLevel = (level) => Math.pow(level - 1, 2) * 100;

export function addXp(userId, amount) {
  if (!amount) return;
  const u = get('SELECT xp, level FROM users WHERE id = ?', userId);
  if (!u) return;
  const xp = u.xp + amount;
  const level = levelForXp(xp);
  run('UPDATE users SET xp = ?, level = ? WHERE id = ?', xp, level, userId);
  if (level > u.level) {
    notify(userId, 'level_up', { level, credits: 0 });
    pushToUser(userId, { type: 'level_up', level });
  }
  if (level >= 5) unlockAchievement(userId, 'level_5');
}

// ---------- Achievements ----------

export function unlockAchievement(userId, code) {
  const a = get('SELECT * FROM achievements WHERE code = ?', code);
  if (!a) return;
  const res = run(
    'INSERT OR IGNORE INTO user_achievements(user_id, achievement_id, unlocked_at) VALUES (?, ?, ?)',
    userId, a.id, now(),
  );
  if (res.changes === 1) {
    addXp(userId, a.xp_reward);
    notify(userId, 'achievement', { code, xp: a.xp_reward });
  }
}

// ---------- Daily missions ----------

export function progressMission(userId, code, inc = 1) {
  const def = DAILY_MISSIONS.find((m) => m.code === code);
  if (!def) return;
  const day = dayStr();
  run('INSERT OR IGNORE INTO user_missions(user_id, day, code, progress, claimed) VALUES (?, ?, ?, 0, 0)', userId, day, code);
  const before = get('SELECT progress FROM user_missions WHERE user_id = ? AND day = ? AND code = ?', userId, day, code);
  run(
    'UPDATE user_missions SET progress = MIN(progress + ?, ?) WHERE user_id = ? AND day = ? AND code = ?',
    inc, def.target, userId, day, code,
  );
  if (before && before.progress < def.target && before.progress + inc >= def.target) {
    notify(userId, 'mission_complete', { code, reward: def.reward_credits });
  }
}

// ---------- Users ----------

export function publicUser(u, extra = {}) {
  if (!u) return null;
  return {
    id: u.id,
    username: u.username,
    role: u.role,
    avatar: u.avatar,
    avatarBg: u.avatar_bg,
    bio: u.bio,
    xp: u.xp,
    level: u.level,
    createdAt: u.created_at,
    online: isOnline(u.id),
    lastSeen: u.last_seen,
    suspended: !!u.is_suspended,
    emailVerified: !!u.email_verified,
    ...extra,
  };
}

export function selfUser(u) {
  return {
    ...publicUser(u, { online: true }),
    email: u.email || '',
    adminCode: u.role === 'admin' ? u.admin_code : undefined,
    credits: getBalance(u.id),
    quality: u.quality,
    sound: !!u.sound,
    tutorialDone: !!u.tutorial_done,
    dailyStreak: u.daily_streak,
    lastDailyDate: u.last_daily_date,
    isAdmin: u.role === 'admin',
  };
}

export function areFriends(a, b) {
  return !!get('SELECT 1 AS x FROM friendships WHERE user_id = ? AND friend_id = ?', a, b);
}

export function isBlockedBetween(a, b) {
  return !!get(
    'SELECT 1 AS x FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)',
    a, b, b, a,
  );
}

// ---------- Admin log ----------

export function adminLog(adminId, action, targetType = null, targetId = null, details = {}) {
  run(
    'INSERT INTO admin_logs(admin_id, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    adminId, action, targetType, targetId == null ? null : String(targetId), JSON.stringify(details), now(),
  );
}

// ---------- Misc ----------

export function asyncRoute(fn) {
  return (req, res, next) => {
    try {
      const out = fn(req, res, next);
      if (out && typeof out.then === 'function') out.catch(next);
    } catch (e) {
      next(e);
    }
  };
}

// Escapes LIKE wildcards so user input is matched literally (use with ESCAPE '\\').
export function likePattern(q) {
  return `%${String(q).replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}

export function parsePagination(query, defaultLimit = 24, maxLimit = 100) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

// Item asset URLs. Local uploads start with /uploads/; external URLs must be http(s).
export function itemAssets(r) {
  return { imageUrl: r.image_url ?? null, modelUrl: r.model_url ?? null };
}

export function mapInventoryRows(rows) {
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    itemId: r.item_id,
    acquiredFrom: r.acquired_from,
    ref: r.ref,
    locked: !!r.is_locked,
    listed: !!r.is_listed,
    favorite: !!r.favorite,
    createdAt: r.created_at,
    item: {
      id: r.item_id,
      name: r.name,
      category: r.category,
      rarity: r.rarity,
      quality: r.quality,
      collection: r.collection,
      description: r.description,
      baseValue: r.base_value,
      color: r.color,
      accent: r.accent,
      pattern: r.pattern,
      ...itemAssets(r),
    },
  }));
}

export function listingWithItem(row, viewerId) {
  return {
    id: row.id,
    price: row.price,
    createdAt: row.created_at,
    status: row.status,
    seller: { id: row.seller_id, username: row.seller_username, avatar: row.seller_avatar, avatarBg: row.seller_avatar_bg, level: row.seller_level, online: isOnline(row.seller_id) },
    inventoryId: row.inventory_id,
    mine: viewerId != null && row.seller_id === viewerId,
    item: {
      id: row.item_id,
      name: row.name,
      category: row.category,
      rarity: row.rarity,
      quality: row.quality,
      collection: row.collection,
      description: row.description,
      baseValue: row.base_value,
      color: row.color,
      accent: row.accent,
      pattern: row.pattern,
      ...itemAssets(row),
    },
  };
}

export function countUsersOnline() {
  return all('SELECT user_id FROM balances').length >= 0 && isOnline(-1) ? 0 : undefined;
}
