// Thin fetch wrapper for the MIRSA CASE API.
export class ApiError extends Error {
  code: string;
  status: number;
  data: any;

  constructor(code: string, status: number, data: any = null) {
    super(code);
    this.code = code;
    this.status = status;
    this.data = data;
  }
}

const KEY = 'mirsa_token';
let memory = '';
export function getToken() { try { return localStorage.getItem(KEY) || memory; } catch { return memory; } }
export function setToken(t: string) {
  memory = t;
  try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch { /* storage blocked */ }
}

type Opts = { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; signal?: AbortSignal };

export async function api<T = any>(path: string, opts: Opts = {}): Promise<T> {
  const method = opts.method || 'GET';
  const headers: Record<string, string> = { 'x-requested-with': 'mirsa' };
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as any)?.name === 'AbortError') throw e;
    throw new ApiError('NETWORK_ERROR', 0);
  }
  let data: any = null;
  const text = await res.text();
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }
  if (res.ok && data?.token && path.startsWith('/api/auth/')) setToken(data.token);
  if (res.ok && path === '/api/auth/logout') setToken('');
  if (res.status === 401 && data?.error === 'UNAUTHORIZED') {
    setToken('');
    window.dispatchEvent(new Event('mirsa:unauthorized'));
  }
  if (!res.ok) {
    throw new ApiError(data?.error || 'SERVER_ERROR', res.status, data);
  }
  return data as T;
}

export const get = <T = any>(path: string) => api<T>(path);
export const post = <T = any>(path: string, body: unknown = {}) => api<T>(path, { method: 'POST', body });
export const patch = <T = any>(path: string, body: unknown = {}) => api<T>(path, { method: 'PATCH', body });
export const put = <T = any>(path: string, body: unknown = {}) => api<T>(path, { method: 'PUT', body });
export const del = <T = any>(path: string) => api<T>(path, { method: 'DELETE' });

// Uploads a raw binary body (for example a banner image) with the same auth and CSRF headers.
export async function postRaw<T = any>(path: string, body: Blob, contentType: string): Promise<T> {
  const headers: Record<string, string> = { 'x-requested-with': 'mirsa', 'content-type': contentType };
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', headers, credentials: 'same-origin', body });
  } catch {
    throw new ApiError('NETWORK_ERROR', 0);
  }
  let data: any = null;
  const text = await res.text();
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }
  if (!res.ok) {
    if (res.status === 401 && data?.error === 'UNAUTHORIZED') {
      setToken('');
      window.dispatchEvent(new Event('mirsa:unauthorized'));
    }
    throw new ApiError(data?.error || 'SERVER_ERROR', res.status, data);
  }
  return data as T;
}

export function qs(params: Record<string, string | number | undefined | null>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}
