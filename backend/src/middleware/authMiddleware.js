import crypto from 'node:crypto';
import { query } from '../config/database.js';
import { AppError } from './errorMiddleware.js';

export const SESSION_COOKIE_NAME = 'tv_session';
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export function hashSessionToken(rawToken) {
  const secret = process.env.SESSION_SECRET || 'dev-insecure-fallback-change-in-prod';
  return crypto.createHmac('sha256', secret).update(rawToken).digest('hex');
}

export function getCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  const secure = process.env.COOKIE_SECURE
    ? process.env.COOKIE_SECURE === 'true'
    : isProd;
  const sameSite = process.env.COOKIE_SAME_SITE || (isProd && secure ? 'none' : 'lax');

  return {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    maxAge: SESSION_TTL_MS,
  };
}

/**
 * Validates the HTTP-only session cookie against PostgreSQL sessions table.
 * Rejects missing, expired, or revoked sessions with HTTP 401.
 */
export async function requireAuth(req, res, next) {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 32) {
      return next(new AppError(401, 'Authentication required', 'UNAUTHENTICATED'));
    }

    const tokenHash = hashSessionToken(rawToken);
    const result = await query(
      `SELECT
         s.id AS session_id,
         s.csrf_token,
         s.expires_at,
         s.revoked_at,
         u.id AS user_id,
         u.name,
         u.email,
         u.role,
         u.created_at AS user_created_at
       FROM sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()`,
      [tokenHash]
    );

    if (result.rowCount !== 1) {
      return next(new AppError(401, 'Session is invalid or expired', 'UNAUTHENTICATED'));
    }

    const row = result.rows[0];
    req.user = {
      id: row.user_id,
      name: row.name,
      email: row.email,
      role: row.role,
      created_at: row.user_created_at,
    };
    req.session = {
      id: row.session_id,
      csrfToken: row.csrf_token,
      expiresAt: row.expires_at,
    };

    // Non-blocking best-effort activity timestamp update
    query('UPDATE sessions SET last_seen_at = NOW() WHERE id = $1', [row.session_id]).catch(() => {});

    return next();
  } catch (err) {
    return next(err);
  }
}
