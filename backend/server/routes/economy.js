import { Router } from 'express';
import { get, all, run, tx, getSetting } from '../db.js';
import { requireAuth, optionalAuth } from '../auth.js';
import {
  err, now, dayStr, asyncRoute, getBalance, changeBalance, notify, addXp, unlockAchievement,
  progressMission, parsePagination,
} from '../core.js';
import { DAILY_MISSIONS } from '../constants.js';
import { rateLimit } from '../ratelimit.js';

const router = Router();

function dailyState(user) {
  const today = dayStr();
  const yesterday = dayStr(now() - 86400000);
  const base = Number(getSetting('daily_bonus', '100'));
  const step = Number(getSetting('daily_bonus_streak_step', '10'));
  const maxBonus = Number(getSetting('daily_bonus_streak_max', '100'));
  const claimedToday = user.last_daily_date === today;
  const nextStreak = user.last_daily_date === yesterday || claimedToday ? user.daily_streak + (claimedToday ? 0 : 1) : 1;
  const streak = claimedToday ? user.daily_streak : (user.last_daily_date === yesterday ? user.daily_streak : 0);
  const nextAt = (Math.floor(now() / 86400000) + 1) * 86400000;
  return {
    canClaim: !claimedToday,
    amount: base + Math.min(Math.max(nextStreak - 1, 0) * step, maxBonus),
    base,
    step,
    maxBonus,
    streak,
    nextStreak: claimedToday ? user.daily_streak : nextStreak,
    nextAt,
  };
}

router.get('/economy/overview', requireAuth, (req, res) => {
  res.json({ credits: getBalance(req.user.id), daily: dailyState(req.user) });
});

router.post('/daily/claim', requireAuth, rateLimit({ windowMs: 60000, max: 10 }), asyncRoute(async (req, res) => {
  const result = tx(() => {
    const user = get('SELECT * FROM users WHERE id = ?', req.user.id);
    const today = dayStr();
    if (user.last_daily_date === today) err(409, 'DAILY_ALREADY_CLAIMED');
    const state = dailyState(user);
    const streak = state.nextStreak;
    const amount = state.amount;
    const credits = changeBalance(user.id, amount, 'daily', today, { streak });
    const todayStart = Date.parse(`${today}T00:00:00.000Z`);
    run(
      'INSERT INTO daily_rewards(user_id, amount, streak, day, created_at) VALUES (?, ?, ?, ?, ?)',
      user.id, amount, streak, today, todayStart,
    );
    run('UPDATE users SET last_daily_date = ?, daily_streak = ? WHERE id = ?', today, streak, user.id);
    addXp(user.id, 20);
    if (streak >= 7) unlockAchievement(user.id, 'daily_streak_7');
    notify(user.id, 'daily_claim', { amount, streak });
    return { amount, streak, credits };
  });
  res.json(result);
}));

router.get('/daily/history', requireAuth, (req, res) => {
  const rows = all('SELECT id, amount, streak, day, created_at FROM daily_rewards WHERE user_id = ? ORDER BY created_at DESC LIMIT 60', req.user.id);
  res.json({ items: rows.map((r) => ({ id: r.id, amount: r.amount, streak: r.streak, day: r.day, createdAt: r.created_at })) });
});

router.get('/transactions', requireAuth, (req, res) => {
  const { page, limit, offset } = parsePagination(req.query, 20, 100);
  const total = get('SELECT COUNT(*) AS c FROM transactions WHERE user_id = ?', req.user.id).c;
  const rows = all('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?', req.user.id, limit, offset);
  res.json({
    page, limit, total,
    items: rows.map((r) => {
      let meta = {};
      try { meta = JSON.parse(r.meta || '{}'); } catch { /* ignore */ }
      return { id: r.id, type: r.type, amount: r.amount, balanceAfter: r.balance_after, ref: r.ref, meta, createdAt: r.created_at };
    }),
  });
});

router.get('/missions', requireAuth, (req, res) => {
  const day = dayStr();
  const rows = all('SELECT code, progress, claimed FROM user_missions WHERE user_id = ? AND day = ?', req.user.id, day);
  const map = Object.fromEntries(rows.map((r) => [r.code, r]));
  res.json({
    day,
    items: DAILY_MISSIONS.map((m) => ({
      code: m.code,
      target: m.target,
      rewardCredits: m.reward_credits,
      rewardXp: m.reward_xp,
      progress: Math.min(map[m.code]?.progress || 0, m.target),
      claimed: !!map[m.code]?.claimed,
    })),
  });
});

router.post('/missions/:code/claim', requireAuth, asyncRoute(async (req, res) => {
  const def = DAILY_MISSIONS.find((m) => m.code === req.params.code);
  if (!def) err(404, 'MISSION_NOT_FOUND');
  const out = tx(() => {
    const day = dayStr();
    const row = get('SELECT * FROM user_missions WHERE user_id = ? AND day = ? AND code = ?', req.user.id, day, def.code);
    if (!row || row.progress < def.target) err(400, 'MISSION_NOT_COMPLETE');
    if (row.claimed) err(409, 'MISSION_ALREADY_CLAIMED');
    run('UPDATE user_missions SET claimed = 1 WHERE user_id = ? AND day = ? AND code = ?', req.user.id, day, def.code);
    const credits = changeBalance(req.user.id, def.reward_credits, 'mission', `${day}:${def.code}`, { mission: def.code });
    addXp(req.user.id, def.reward_xp);
    return { credits, rewardCredits: def.reward_credits, rewardXp: def.reward_xp };
  });
  res.json(out);
}));

router.get('/achievements', optionalAuth, (req, res) => {
  const targetId = req.query.userId ? Number(req.query.userId) : req.user?.id;
  const rows = all('SELECT * FROM achievements ORDER BY sort_order ASC');
  const unlockedRows = targetId ? all(
    'SELECT ua.achievement_id, ua.unlocked_at FROM user_achievements ua JOIN achievements a ON a.id = ua.achievement_id WHERE ua.user_id = ?',
    targetId,
  ) : [];
  const unlocked = new Map(unlockedRows.map((r) => [r.achievement_id, r.unlocked_at]));
  res.json({
    items: rows.map((a) => ({ id: a.id, code: a.code, icon: a.icon, xpReward: a.xp_reward, unlocked: unlocked.has(a.id), unlockedAt: unlocked.get(a.id) || null })),
    unlockedCount: unlocked.size,
    total: rows.length,
  });
});

router.get('/announcements', (_req, res) => {
  const rows = all('SELECT id, title, body, created_at FROM announcements WHERE is_active = 1 ORDER BY created_at DESC LIMIT 10');
  res.json({
    items: rows.map((r) => {
      let title = {}; let body = {};
      try { title = JSON.parse(r.title); } catch { /* ignore */ }
      try { body = JSON.parse(r.body); } catch { /* ignore */ }
      return { id: r.id, title, body, createdAt: r.created_at };
    }),
  });
});

router.get('/public/drops', (_req, res) => {
  const rows = all(
    `SELECT o.created_at, u.username, it.name AS item_name, it.rarity, it.base_value
     FROM case_openings o JOIN users u ON u.id = o.user_id JOIN items it ON it.id = o.item_id
     WHERE it.rarity IN ('covert', 'special') ORDER BY o.created_at DESC LIMIT 10`,
  );
  res.json({ items: rows.map((r) => ({ username: r.username, itemName: r.item_name, rarity: r.rarity, value: r.base_value, createdAt: r.created_at })) });
});

router.get('/public/stats', (_req, res) => {
  res.json({
    users: get("SELECT COUNT(*) AS c FROM users WHERE role = 'user' AND is_suspended = 0").c,
    casesOpened: get('SELECT COUNT(*) AS c FROM case_openings').c,
    items: get('SELECT COUNT(*) AS c FROM items WHERE is_active = 1').c,
    listings: get("SELECT COUNT(*) AS c FROM listings WHERE status = 'active'").c,
    creditsSupply: get('SELECT COALESCE(SUM(credits), 0) AS c FROM balances').c,
  });
});

export default router;
