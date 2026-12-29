// Small in-memory sliding-window rate limiter used for auth and social endpoints.
const buckets = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) buckets.delete(key);
  }
}, 60000).unref?.();

export function rateLimit({ windowMs = 60000, max = 60, keyFn = null, message = 'RATE_LIMITED' } = {}) {
  return (req, res, next) => {
    const now = Date.now();
    const key = keyFn ? keyFn(req) : `${req.ip}:${req.baseUrl}${req.path}`;
    let entry = buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader('Retry-After', Math.ceil((entry.resetAt - now) / 1000));
      return res.status(429).json({ error: message });
    }
    return next();
  };
}
