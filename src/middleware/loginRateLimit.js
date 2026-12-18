const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const attempts = new Map();

export function activityLimiter(req, res, next) {
  const now = Date.now();
  const key = req.ip;
  const recent = (attempts.get(key) || []).filter((timestamp) => now - timestamp < WINDOW_MS);
  if (recent.length >= MAX_ATTEMPTS) {
    res.setHeader('Retry-After', String(Math.ceil((WINDOW_MS - (now - recent[0])) / 1000)));
    return res.status(429).json({ success: false, message: 'Terlalu banyak percobaan login', data: null, meta: { requestId: req.requestId, code: 'RATE_LIMITED' } });
  }
  recent.push(now);
  attempts.set(key, recent);
  if (attempts.size > 10000) {
    for (const [ip, timestamps] of attempts) if (!timestamps.length || now - timestamps[timestamps.length - 1] >= WINDOW_MS) attempts.delete(ip);
  }
  next();
}
