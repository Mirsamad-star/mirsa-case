export type Rarity = 'consumer' | 'industrial' | 'milspec' | 'restricted' | 'classified' | 'covert' | 'special';
export type Category = 'rifle' | 'pistol' | 'sniper' | 'smg' | 'shotgun' | 'knife' | 'glove' | 'sticker' | 'collectible' | 'other';
export type Lang = 'uz' | 'ru' | 'en';
export type Quality = 'low' | 'medium' | 'high';

export interface Item {
  id: number;
  name: string;
  category: Category;
  rarity: Rarity;
  quality: string;
  collection: string;
  description: string;
  baseValue: number;
  color: string;
  accent: string;
  pattern: number;
  // Catalog-managed assets. When imageUrl is empty the original procedural SVG art is shown.
  imageUrl?: string | null;
  modelUrl?: string | null;
}

export interface InventoryItem {
  id: number;
  userId: number;
  itemId: number;
  acquiredFrom: string;
  ref: string | null;
  locked: boolean;
  listed: boolean;
  favorite: boolean;
  createdAt: number;
  item: Item;
}

export interface PublicUser {
  id: number;
  username: string;
  role: 'user' | 'admin';
  avatar: string;
  avatarBg: string;
  bio: string;
  xp: number;
  level: number;
  createdAt: number;
  online: boolean;
  lastSeen: number | null;
  suspended: boolean;
  emailVerified: boolean;
}

export interface SelfUser extends PublicUser {
  email: string;
  adminCode?: string;
  credits: number;
  quality: Quality;
  sound: boolean;
  tutorialDone: boolean;
  dailyStreak: number;
  lastDailyDate: string | null;
  isAdmin: boolean;
}

export interface CaseInfo {
  id: number;
  slug: string;
  price: number;
  sortOrder: number;
  baseColor: string;
  glowColor: string;
  bgFrom: string;
  bgTo: string;
  animation: string;
  active: boolean;
  poolCount?: number;
  highlights?: Array<{ id: number; name: string; rarity: Rarity; category: Category; color: string; accent: string; baseValue: number }>;
}

export interface CasePoolItem extends Item {
  weight: number;
  probability: number;
}

export interface Listing {
  id: number;
  price: number;
  createdAt: number;
  status?: string;
  seller: PublicUser;
  inventoryId: number;
  mine: boolean;
  item: Item;
  buyer?: string | null;
  soldAt?: number;
}

export interface NotificationItem {
  id: number;
  type: string;
  data: Record<string, any>;
  readAt: number | null;
  createdAt: number;
}

export interface ToastItem {
  id: number;
  kind: 'success' | 'error' | 'info' | 'gold';
  text: string;
}
