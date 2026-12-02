// Lightweight per-process abuse guard. Production deployments with
// multiple instances should replace this with a shared store (for example Redis).
export function createRateLimiter({ windowMs = 60_000, max = 12 } = {}) {
  const clients = new Map();

  return function rateLimit(req, res, next) {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || "unknown";
    let entry = clients.get(key);

    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      clients.set(key, entry);
    }

    entry.count += 1;
    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, max - entry.count)));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json({
        error: "APP_RATE_LIMIT",
        retryAfterSeconds: retryAfter,
        message: "درخواست‌ها در مدت کوتاهی زیاد شده‌اند؛ کمی بعد دوباره امتحان کن."
      });
    }

    return next();
  };
}
