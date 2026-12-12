class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const wrap = (handler) => (req, res, next) => Promise.resolve().then(() => handler(req, res, next)).catch(next);

function fail(status, message) {
  throw new HttpError(status, message);
}

function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
  if (error.code === 11000) return res.status(409).json({ error: "A record already has this identity or assignment" });
  if (["ValidationError", "CastError"].includes(error.name) || error.type === "entity.parse.failed")
    return res.status(400).json({ error: "Invalid request data" });
  if (error.type === "entity.too.large") return res.status(413).json({ error: "Request body is too large" });
  console.error("Unhandled API error", error.name, error.code || "");
  res.status(500).json({ error: "Internal server error" });
}

function rateLimit(max, windowMs, key = (req) => req.ip, { countSuccess = true } = {}) {
  const buckets = new Map();
  let sweepAt = 0;
  return (req, res, next) => {
    const now = Date.now();
    if (now >= sweepAt) {
      for (const [id, bucket] of buckets) if (bucket.until <= now) buckets.delete(id);
      sweepAt = now + windowMs;
    }
    const id = key(req);
    let bucket = buckets.get(id);
    if (!bucket || bucket.until <= now) {
      if (!bucket && buckets.size >= 10000) return res.status(429).json({ error: "Too many requests" });
      bucket = { count: 0, until: now + windowMs };
      buckets.set(id, bucket);
    }
    if (++bucket.count > max) {
      res.setHeader("Retry-After", Math.ceil((bucket.until - now) / 1000));
      return res.status(429).json({ error: "Too many requests. Try again later." });
    }
    if (!countSuccess) res.once("finish", () => {
      if (res.statusCode >= 200 && res.statusCode < 300) bucket.count--;
    });
    next();
  };
}

function positiveInt(value, fallback, maximum) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1)
    fail(400, "Expected a positive integer");
  return Math.min(Number(value), maximum);
}

module.exports = { HttpError, wrap, fail, errorHandler, rateLimit, positiveInt };
