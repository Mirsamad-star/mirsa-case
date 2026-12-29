// Shared game constants for MIRSA CASE.

export const RARITIES = ['consumer', 'industrial', 'milspec', 'restricted', 'classified', 'covert', 'special'];

export const RARITY_INFO = {
  consumer: { order: 1, color: '#b0c3d9', value: [30, 90], bot: 0.5 },
  industrial: { order: 2, color: '#5e98d9', value: [90, 220], bot: 0.52 },
  milspec: { order: 3, color: '#4b69ff', value: [220, 550], bot: 0.55 },
  restricted: { order: 4, color: '#8847ff', value: [550, 1400], bot: 0.58 },
  classified: { order: 5, color: '#d32ce6', value: [1400, 3500], bot: 0.62 },
  covert: { order: 6, color: '#eb4b4b', value: [3500, 9000], bot: 0.66 },
  special: { order: 7, color: '#ffd700', value: [9000, 30000], bot: 0.72 },
};

export const CATEGORIES = ['rifle', 'pistol', 'sniper', 'smg', 'shotgun', 'knife', 'glove', 'sticker', 'collectible', 'other'];

export const CONDITIONS = ['Factory New', 'Minimal Wear', 'Field-Tested', 'Well-Worn', 'Battle-Scarred'];

// Case definitions. `dist` is rarity -> percent weight. `filter` limits which categories can drop.
// `rtp` is the target return-to-player ratio used to derive the price from the pool value.
export const CASE_DEFS = [
  {
    slug: 'starter', sort: 1, rtp: 0.95, animation: 'burst',
    colors: { base: '#3b4252', glow: '#7dd3fc', from: '#0b1220', to: '#1e3a5f' },
    dist: { consumer: 70, industrial: 24, milspec: 5.5, restricted: 0.45, classified: 0.05 },
  },
  {
    slug: 'bronze', sort: 2, rtp: 0.9, animation: 'slam',
    colors: { base: '#8a4b2a', glow: '#f59e0b', from: '#1a0f08', to: '#4a2410' },
    dist: { consumer: 40, industrial: 36, milspec: 19, restricted: 4.3, classified: 0.65, covert: 0.05 },
  },
  {
    slug: 'silver', sort: 3, rtp: 0.9, animation: 'pulse',
    colors: { base: '#9aa5b1', glow: '#e2e8f0', from: '#0d1117', to: '#2b3440' },
    dist: { consumer: 20, industrial: 35, milspec: 33, restricted: 10, classified: 1.7, covert: 0.28, special: 0.02 },
  },
  {
    slug: 'gold', sort: 4, rtp: 0.9, animation: 'beam',
    colors: { base: '#c79a2e', glow: '#ffd700', from: '#1a1405', to: '#4d3a09' },
    dist: { industrial: 25, milspec: 45, restricted: 23, classified: 5.5, covert: 1.4, special: 0.1 },
  },
  {
    slug: 'elite', sort: 5, rtp: 0.9, animation: 'vortex',
    colors: { base: '#1e293b', glow: '#38bdf8', from: '#04070f', to: '#0c2a4a' },
    dist: { milspec: 35, restricted: 42, classified: 17, covert: 5.4, special: 0.6 },
  },
  {
    slug: 'premium', sort: 6, rtp: 0.9, animation: 'shatter',
    colors: { base: '#4c1d95', glow: '#c084fc', from: '#0f0524', to: '#3b1470' },
    dist: { milspec: 20, restricted: 45, classified: 25, covert: 8.5, special: 1.5 },
  },
  {
    slug: 'legendary', sort: 7, rtp: 0.9, animation: 'storm',
    colors: { base: '#7f1d1d', glow: '#f97316', from: '#1f0505', to: '#5a1010' },
    dist: { restricted: 30, classified: 42, covert: 23, special: 5 },
  },
  {
    slug: 'knife', sort: 8, rtp: 0.9, animation: 'slash', filter: ['knife'],
    colors: { base: '#111827', glow: '#ef4444', from: '#12060a', to: '#3f0d18' },
    dist: { restricted: 20, classified: 40, covert: 30, special: 10 },
  },
  {
    slug: 'glove', sort: 9, rtp: 0.9, animation: 'grip', filter: ['glove'],
    colors: { base: '#064e3b', glow: '#34d399', from: '#03120e', to: '#0b3b2e' },
    dist: { restricted: 22, classified: 40, covert: 29, special: 9 },
  },
  {
    slug: 'exclusive', sort: 10, rtp: 0.9, animation: 'royal',
    colors: { base: '#171717', glow: '#ffd700', from: '#0a0a0a', to: '#2b2107' },
    dist: { classified: 35, covert: 45, special: 20 },
  },
];

export const DEFAULT_SETTINGS = {
  initial_balance: '200',
  daily_bonus: '100',
  daily_bonus_streak_step: '10',
  daily_bonus_streak_max: '100',
  bot_multipliers: JSON.stringify(Object.fromEntries(RARITIES.map((r) => [r, RARITY_INFO[r].bot]))),
  market_fee_percent: '0',
  bot_resale_markup: '1.25',
  languages: JSON.stringify(['uz', 'ru', 'en']),
  registration_open: '1',
  announcements_banner: '1',
  max_listing_price_multiplier: '5',
  min_listing_price_multiplier: '0.3',
};

export const DAILY_MISSIONS = [
  { code: 'open_cases', target: 3, reward_credits: 60, reward_xp: 40 },
  { code: 'sell_bot', target: 1, reward_credits: 40, reward_xp: 25 },
  { code: 'use_market', target: 1, reward_credits: 50, reward_xp: 30 },
  { code: 'trade_friend', target: 1, reward_credits: 80, reward_xp: 60 },
];

export const ACHIEVEMENTS = [
  { code: 'first_case', icon: 'box', xp: 50 },
  { code: 'ten_cases', icon: 'boxes', xp: 150 },
  { code: 'hundred_cases', icon: 'package-open', xp: 600 },
  { code: 'first_item', icon: 'gem', xp: 25 },
  { code: 'collector_25', icon: 'library', xp: 200 },
  { code: 'collector_100', icon: 'vault', xp: 800 },
  { code: 'first_sale', icon: 'coins', xp: 50 },
  { code: 'first_purchase', icon: 'shopping-cart', xp: 50 },
  { code: 'first_trade', icon: 'repeat', xp: 80 },
  { code: 'first_friend', icon: 'users', xp: 40 },
  { code: 'first_message', icon: 'message-circle', xp: 20 },
  { code: 'covert_pull', icon: 'flame', xp: 200 },
  { code: 'special_pull', icon: 'crown', xp: 500 },
  { code: 'daily_streak_7', icon: 'calendar-check', xp: 300 },
  { code: 'level_5', icon: 'star', xp: 250 },
  { code: 'market_seller', icon: 'store', xp: 80 },
];
