const noopLimiter = (_req, _res, next) => next();

// Rate limiting must remain strictly stateless across instances (handled at Cloudflare Edge / gateway
// rather than process-local MemoryStore caches).
export function apiLimiter(req, res, next) {
  return noopLimiter(req, res, next);
}

export function authLimiter(req, res, next) {
  return noopLimiter(req, res, next);
}
