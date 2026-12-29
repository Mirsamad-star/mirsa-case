import { WebSocketServer } from 'ws';
import { verifyToken, parseCookies, COOKIE_NAME } from './auth.js';
import { run } from './db.js';

/** @type {Map<number, Set<import('ws').WebSocket>>} */
const clients = new Map();
let wss = null;

export function attachRealtime(server) {
  wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

  server.on('upgrade', (req, socket, head) => {
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { socket.destroy(); return; }
    if (url.pathname !== '/ws') return; // let other handlers (Vite HMR) handle it
    const cookies = parseCookies(req.headers.cookie || '');
    const token = url.searchParams.get('token') || cookies[COOKIE_NAME] || '';
    const payload = token ? verifyToken(token) : null;
    if (!payload) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.userId = Number(payload.sub);
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    const userId = ws.userId;
    const wasOffline = !clients.has(userId);
    if (!clients.has(userId)) clients.set(userId, new Set());
    clients.get(userId).add(ws);
    run('UPDATE users SET last_seen = ? WHERE id = ?', Date.now(), userId);

    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg && msg.type === 'ping') ws.send(JSON.stringify({ type: 'pong', t: Date.now() }));
      } catch { /* ignore malformed frames */ }
    });
    ws.on('close', () => {
      const set = clients.get(userId);
      if (!set) return;
      set.delete(ws);
      if (set.size === 0) {
        clients.delete(userId);
        const ts = Date.now();
        run('UPDATE users SET last_seen = ? WHERE id = ?', ts, userId);
        broadcast({ type: 'presence', userId, online: false, lastSeen: ts });
      }
    });
    ws.on('error', () => { try { ws.close(); } catch { /* ignore */ } });

    ws.send(JSON.stringify({ type: 'hello', userId, online: onlineIds(), onlineCount: clients.size }));
    if (wasOffline) broadcast({ type: 'presence', userId, online: true, lastSeen: Date.now() });
  });

  // Heartbeat to drop dead sockets.
  const timer = setInterval(() => {
    if (!wss) return;
    for (const ws of wss.clients) {
      if (ws.isAlive === false) { try { ws.terminate(); } catch { /* ignore */ } continue; }
      ws.isAlive = false;
      try { ws.ping(); } catch { /* ignore */ }
    }
  }, 30000);
  timer.unref?.();
  return wss;
}

export function pushToUser(userId, payload) {
  const set = clients.get(Number(userId));
  if (!set || set.size === 0) return;
  const text = JSON.stringify(payload);
  for (const ws of set) {
    if (ws.readyState === 1) {
      try { ws.send(text); } catch { /* ignore */ }
    }
  }
}

export function broadcast(payload) {
  if (!wss) return;
  const text = JSON.stringify(payload);
  for (const ws of wss.clients) {
    if (ws.readyState === 1) {
      try { ws.send(text); } catch { /* ignore */ }
    }
  }
}

export function isOnline(userId) {
  return clients.has(Number(userId));
}
export function onlineIds() {
  return [...clients.keys()];
}
export function onlineCount() {
  return clients.size;
}
