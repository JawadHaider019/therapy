/**
 * Minimal fixed-window rate limiter.
 *
 * Deliberately dependency-free and in-process. That is adequate for a single
 * Node instance, which is what this app runs as.
 *
 * LIMITATION, stated rather than hidden: the counters live in this process's
 * memory. Behind more than one instance, or on a platform that restarts the
 * process freely, the effective limit multiplies. If you scale out, move this
 * to a shared store (Redis) or put the limit in front of the app at the proxy.
 */
const buckets = new Map();

export function rateLimit({ windowMs, max, key = (req) => req.ip, message }) {
  return (req, res, next) => {
    const now = Date.now();
    const id = key(req) ?? 'unknown';
    const bucket = buckets.get(id);

    if (!bucket || now > bucket.resetAt) {
      buckets.set(id, { count: 1, resetAt: now + windowMs });
      return next();
    }

    bucket.count += 1;
    if (bucket.count > max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: message || 'Too many attempts. Please try again shortly.',
        retryAfter,
      });
    }
    next();
  };
}

/** Periodic sweep so the map cannot grow without bound. */
const sweep = setInterval(() => {
  const now = Date.now();
  for (const [id, bucket] of buckets) {
    if (now > bucket.resetAt) buckets.delete(id);
  }
}, 60_000);
sweep.unref();

export function _resetAllBuckets() {
  buckets.clear();
}
