import { getToken } from './api';
import { useApp } from '../store/app';
import { notifText } from './notifyText';
import { sfx } from './sound';

// Dispatches a DOM event so pages can refresh live data (market, trades, chat, friends, ...).
export function emitEvent(type: string, detail?: any) {
  window.dispatchEvent(new CustomEvent('mirsa:event', { detail: { type, ...(detail || {}) } }));
}

export function onEvent(handler: (e: any) => void): () => void {
  const fn = (ev: Event) => handler((ev as CustomEvent).detail || {});
  window.addEventListener('mirsa:event', fn);
  return () => window.removeEventListener('mirsa:event', fn);
}

let ws: WebSocket | null = null;
let reconnectTimer: number | null = null;
let reconnectDelay = 1000;
let wantConnected = false;
let pingTimer: number | null = null;

export function connectRealtime() {
  wantConnected = true;
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  open();
}

function open() {
  if (!wantConnected) return;
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  try {
    ws = new WebSocket(`${proto}://${window.location.host}/ws?token=${encodeURIComponent(getToken())}`);
  } catch {
    scheduleReconnect();
    return;
  }
  ws.onopen = () => {
    reconnectDelay = 1000;
    if (pingTimer) window.clearInterval(pingTimer);
    pingTimer = window.setInterval(() => {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ping' }));
    }, 25000);
  };
  ws.onmessage = (ev) => {
    let msg: any;
    try { msg = JSON.parse(ev.data); } catch { return; }
    handle(msg);
  };
  ws.onclose = () => {
    if (pingTimer) { window.clearInterval(pingTimer); pingTimer = null; }
    ws = null;
    if (wantConnected) scheduleReconnect();
  };
  ws.onerror = () => { try { ws?.close(); } catch { /* ignore */ } };
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null;
    reconnectDelay = Math.min(10000, reconnectDelay * 1.5);
    open();
  }, reconnectDelay);
}

export function disconnectRealtime() {
  wantConnected = false;
  if (reconnectTimer) { window.clearTimeout(reconnectTimer); reconnectTimer = null; }
  if (pingTimer) { window.clearInterval(pingTimer); pingTimer = null; }
  if (ws) { try { ws.close(); } catch { /* ignore */ } ws = null; }
}

function handle(msg: any) {
  const store = useApp.getState();
  switch (msg.type) {
    case 'hello':
      store.setPresenceList(msg.online || []);
      break;
    case 'presence':
      store.setPresence(msg.userId, msg.online);
      if (msg.online === false && msg.lastSeen) emitEvent('presence', { userId: msg.userId, online: false, lastSeen: msg.lastSeen });
      break;
    case 'notification': {
      store.pushNotification(msg.notification);
      const text = notifText(msg.notification);
      if (text) store.toast(text, 'gold');
      sfx.message();
      break;
    }
    case 'balance':
      store.setCredits(msg.credits);
      break;
    case 'level_up':
      store.refreshUser();
      break;
    case 'account_suspended':
      store.toast('ACCOUNT_SUSPENDED', 'error');
      store.logout().finally(() => { window.location.href = '/login'; });
      break;
    case 'global:drop':
      if (msg.drop) store.addDrop(msg.drop);
      emitEvent('global:drop', { drop: msg.drop });
      break;
    case 'chat:message':
      emitEvent('chat:message', { message: msg.message, user: msg.user });
      break;
    case 'chat:read':
      emitEvent('chat:read', { by: msg.by });
      break;
    case 'chat:typing':
      emitEvent('chat:typing', { from: msg.from, username: msg.username });
      break;
    case 'trade:update':
      emitEvent('trade:update', { tradeId: msg.tradeId, status: msg.status });
      store.refreshUser();
      break;
    case 'market:new':
      emitEvent('market:new', { listing: msg.listing });
      break;
    case 'market:removed':
      emitEvent('market:removed', { listingId: msg.listingId });
      break;
    case 'market:sold':
      emitEvent('market:sold', { listingId: msg.listingId });
      break;
    case 'bot:stock':
      emitEvent('bot:stock');
      break;
    case 'friends:update':
      emitEvent('friends:update');
      store.refreshUser();
      break;
    case 'announcement:new':
      emitEvent('announcement:new');
      break;
    case 'advertisement:update':
      emitEvent('advertisement:update');
      break;
    default:
      break;
  }
}
