import type { Category, Rarity } from '../types';

export const RARITIES: Rarity[] = ['consumer', 'industrial', 'milspec', 'restricted', 'classified', 'covert', 'special'];

export const RARITY_HEX: Record<Rarity, string> = {
  consumer: '#b0c3d9',
  industrial: '#5e98d9',
  milspec: '#4b69ff',
  restricted: '#8847ff',
  classified: '#d32ce6',
  covert: '#eb4b4b',
  special: '#ffd700',
};

export const RARITY_RANK: Record<Rarity, number> = {
  consumer: 1, industrial: 2, milspec: 3, restricted: 4, classified: 5, covert: 6, special: 7,
};

export const CATEGORIES: Category[] = ['rifle', 'pistol', 'sniper', 'smg', 'shotgun', 'knife', 'glove', 'sticker', 'collectible', 'other'];

export const CATEGORY_GLYPH: Record<Category, string> = {
  rifle: '🔫', pistol: '🔫', sniper: '🎯', smg: '💥', shotgun: '💣', knife: '🗡️', glove: '🧤', sticker: '🏷️', collectible: '🏆', other: '🎒',
};

export const AVATARS = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8'];
export const AVATAR_GLYPH: Record<string, string> = {
  a1: '🎯', a2: '🐉', a3: '🦅', a4: '👑', a5: '🔥', a6: '⚡', a7: '💎', a8: '🚀',
};
export const AVATAR_BGS = ['gold', 'violet', 'cyan', 'crimson', 'emerald', 'slate'];
export const AVATAR_BG_STYLE: Record<string, string> = {
  gold: 'linear-gradient(135deg,#7a5a10,#f7cf4d)',
  violet: 'linear-gradient(135deg,#3b1470,#a855f7)',
  cyan: 'linear-gradient(135deg,#0c4a6e,#38bdf8)',
  crimson: 'linear-gradient(135deg,#7f1d1d,#ef4444)',
  emerald: 'linear-gradient(135deg,#064e3b,#34d399)',
  slate: 'linear-gradient(135deg,#1e293b,#64748b)',
};

export const CASE_SLUGS = ['starter', 'bronze', 'silver', 'gold', 'elite', 'premium', 'legendary', 'knife', 'glove', 'exclusive'] as const;

export type CaseSlug = (typeof CASE_SLUGS)[number];
