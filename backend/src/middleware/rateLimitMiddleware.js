import rateLimit from 'express-rate-limit';

export function createAuthRateLimiter() {
  const maxAttempts = Number(process.env.AUTH_RATE_LIMIT_MAX) || (process.env.NODE_ENV === 'test' ? 200 : 20);
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxAttempts,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many authentication attempts. Please try again later.',
      code: 'RATE_LIMITED',
    },
  });
}

export function createApiRateLimiter() {
  const maxRequests = Number(process.env.API_RATE_LIMIT_MAX) || (process.env.NODE_ENV === 'test' ? 1000 : 300);
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many requests. Please slow down.',
      code: 'RATE_LIMITED',
    },
  });
}
