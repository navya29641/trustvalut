import crypto from 'node:crypto';
import { AppError } from './errorMiddleware.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Verifies the session-bound CSRF token header (`X-CSRF-Token`) on all
 * state-changing cookie-authenticated requests using constant-time comparison.
 */
export function requireCsrf(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  if (!req.session?.csrfToken) {
    return next(new AppError(401, 'Authentication required', 'UNAUTHENTICATED'));
  }

  const provided = req.get('x-csrf-token');
  if (!provided || typeof provided !== 'string') {
    return next(new AppError(403, 'Missing CSRF token', 'CSRF_INVALID'));
  }

  const expectedBuf = Buffer.from(req.session.csrfToken, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return next(new AppError(403, 'Invalid CSRF token', 'CSRF_INVALID'));
  }

  return next();
}
