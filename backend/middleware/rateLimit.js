// Small in-process limiter for this single-process demo deployment. Use a shared
// store (for example Redis) when running multiple backend instances.
export function createRateLimiter({ windowMs, max, code = 'RATE_LIMITED', now = Date.now, keyFor } = {}) {
  const clients = new Map();
  return (req, res, next) => {
    const key = typeof keyFor === 'function'
      ? keyFor(req)
      : req.ip || req.socket?.remoteAddress || 'unknown';
    const current = now();
    let entry = clients.get(key);
    if (!entry || current >= entry.resetAt) {
      entry = { count: 0, resetAt: current + windowMs };
      clients.set(key, entry);
    }
    entry.count += 1;
    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, max - entry.count)));
    res.setHeader('RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));
    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.resetAt - current) / 1000))));
      return res.status(429).json({ code, message: 'Too many requests. Please try again later.' });
    }
    // Bound stale entries without a timer that would keep the process alive.
    if (clients.size > 10_000) for (const [client, value] of clients) if (current >= value.resetAt) clients.delete(client);
    return next();
  };
}
