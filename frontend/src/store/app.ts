import { create } from 'zustand';
import { get, post } from '../lib/api';
import { setSoundEnabled } from '../lib/sound';
import type { NotificationItem, SelfUser, ToastItem } from '../types';

export interface GlobalDrop {
  username: string;
  itemName: string;
  rarity: string;
  value: number;
  at: number;
}

interface AppState {
  user: SelfUser | null;
  ready: boolean;
  unread: number;
  online: Record<number, boolean>;
  drops: GlobalDrop[];
  toasts: ToastItem[];
  lastNotification: { n: NotificationItem; seq: number } | null;
  tutorialOpen: boolean;
  init: () => Promise<void>;
  setUser: (u: SelfUser | null) => void;
  refreshUser: () => Promise<void>;
  setCredits: (c: number) => void;
  logout: () => Promise<void>;
  loadUnread: () => Promise<void>;
  setUnread: (n: number) => void;
  incUnread: () => void;
  setPresenceList: (ids: number[]) => void;
  setPresence: (userId: number, online: boolean) => void;
  addDrop: (d: Omit<GlobalDrop, 'at'>) => void;
  pushNotification: (n: NotificationItem) => void;
  toast: (text: string, kind?: ToastItem['kind']) => void;
  dismissToast: (id: number) => void;
  openTutorial: () => void;
  closeTutorial: () => void;
}

let toastSeq = 1;
let notifSeq = 1;

export const useApp = create<AppState>((set, getState) => ({
  user: null,
  ready: false,
  unread: 0,
  online: {},
  drops: [],
  toasts: [],
  lastNotification: null,
  tutorialOpen: false,

  init: async () => {
    try {
      const res = await get<{ user: SelfUser | null }>('/api/auth/me');
      if (res.user && !res.user.suspended) {
        set({ user: res.user, ready: true });
        setSoundEnabled(res.user.sound);
        getState().loadUnread().catch(() => {});
        if (!res.user.tutorialDone) set({ tutorialOpen: true });
      } else {
        set({ user: null, ready: true });
      }
    } catch {
      set({ ready: true });
    }
  },

  setUser: (u) => {
    if (u) setSoundEnabled(u.sound);
    set({ user: u });
  },

  refreshUser: async () => {
    try {
      const res = await get<{ user: SelfUser | null }>('/api/auth/me');
      if (res.user) getState().setUser(res.user);
    } catch { /* ignore */ }
  },

  setCredits: (c) => set((s) => (s.user ? { user: { ...s.user, credits: c } } : {})),

  logout: async () => {
    try { await post('/api/auth/logout'); } catch { /* ignore */ }
    set({ user: null, unread: 0, online: {} });
  },

  loadUnread: async () => {
    try {
      const res = await get<{ unread: number }>('/api/notifications?limit=1');
      set({ unread: res.unread });
    } catch { /* ignore */ }
  },

  setUnread: (n) => set({ unread: Math.max(0, n) }),
  incUnread: () => set((s) => ({ unread: s.unread + 1 })),

  setPresenceList: (ids) => {
    const map: Record<number, boolean> = {};
    for (const id of ids) map[id] = true;
    set({ online: map });
  },
  setPresence: (userId, online) => set((s) => ({ online: { ...s.online, [userId]: online } })),

  addDrop: (d) => set((s) => ({ drops: [{ ...d, at: Date.now() }, ...s.drops].slice(0, 12) })),

  pushNotification: (n) => set((s) => ({
    lastNotification: { n, seq: notifSeq++ },
    unread: s.unread + 1,
  })),

  toast: (text, kind = 'info') => {
    const id = toastSeq++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text }] }));
    window.setTimeout(() => getState().dismissToast(id), 4800);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  openTutorial: () => set({ tutorialOpen: true }),
  closeTutorial: () => set({ tutorialOpen: false }),
}));

export const isUserOnline = (online: Record<number, boolean>, id: number, fallback?: boolean) =>
  online[id] !== undefined ? online[id] : !!fallback;

window.addEventListener('mirsa:unauthorized', () => useApp.setState({ user: null }));
