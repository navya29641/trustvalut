import crypto from 'node:crypto';
import argon2 from 'argon2';
import { z } from 'zod';
import { query, withTransaction } from '../config/database.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { SESSION_TTL_MS, hashSessionToken } from '../middleware/authMiddleware.js';
import { recordAuditEvent } from './auditService.js';

// Precomputed dummy Argon2id hash so failed logins for unknown emails still pay verification cost
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$c2FsdHNhbHRzYWx0c2FsdA$K7J1Q5r8xG9J7v+4y7o2pR8xM5nQ1zT3wV6yZ8aB0cD';

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(120, 'Name cannot exceed 120 characters'),
  email: z
    .string()
    .trim()
    .email('Please provide a valid email address')
    .max(255, 'Email cannot exceed 255 characters')
    .transform((v) => v.toLowerCase()),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password cannot exceed 128 characters')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Valid email is required')
    .transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required').max(128),
});

export async function createSessionForUser({ userId, ip, userAgent, existingRawToken, client }) {
  // Session regeneration: revoke any prior session token sent with this request
  if (existingRawToken && typeof existingRawToken === 'string' && existingRawToken.length >= 32) {
    const oldHash = hashSessionToken(existingRawToken);
    await client.query(
      'UPDATE sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL',
      [oldHash]
    );
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await client.query(
    `INSERT INTO sessions (token_hash, user_id, csrf_token, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      tokenHash,
      userId,
      csrfToken,
      ip || null,
      (userAgent || '').slice(0, 500),
      expiresAt,
    ]
  );

  return { rawToken, csrfToken };
}

export async function registerUser({ name, email, password, ip, userAgent, existingRawToken }) {
  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  try {
    return await withTransaction(async (client) => {
      const existing = await client.query('SELECT id FROM users WHERE LOWER(email) = $1', [email]);
      if (existing.rowCount > 0) {
        throw new AppError(409, 'An account with this email already exists', 'DUPLICATE_EMAIL');
      }

      const userRes = await client.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, 'USER')
         RETURNING id, name, email, role, created_at`,
        [name, email, passwordHash]
      );
      const user = userRes.rows[0];

      const { rawToken, csrfToken } = await createSessionForUser({
        userId: user.id,
        ip,
        userAgent,
        existingRawToken,
        client,
      });

      await recordAuditEvent({
        actorUserId: user.id,
        action: 'REGISTER',
        documentId: null,
        status: 'SUCCESS',
        metadata: { email: user.email, ip: ip || null },
        client,
      });

      return { user, rawToken, csrfToken };
    });
  } catch (err) {
    if (err?.code === '23505') {
      throw new AppError(409, 'An account with this email already exists', 'DUPLICATE_EMAIL');
    }
    throw err;
  }
}

export async function authenticateUser({ email, password, ip, userAgent, existingRawToken }) {
  const userRes = await query(
    'SELECT id, name, email, password_hash, role, created_at FROM users WHERE LOWER(email) = $1',
    [email]
  );

  const userRow = userRes.rows[0] || null;
  let passwordValid = false;

  if (userRow) {
    passwordValid = await argon2.verify(userRow.password_hash, password);
  } else {
    try {
      await argon2.verify(DUMMY_PASSWORD_HASH, password);
    } catch {
      // ignore dummy hash parse edge cases
    }
  }

  if (!userRow || !passwordValid) {
    await recordAuditEvent({
      actorUserId: userRow ? userRow.id : null,
      action: 'LOGIN_FAILED',
      documentId: null,
      status: 'FAILED',
      metadata: {
        attemptedEmail: email,
        reason: 'Invalid credentials',
        ip: ip || null,
      },
    });
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const sessionResult = await withTransaction(async (client) => {
    const { rawToken, csrfToken } = await createSessionForUser({
      userId: userRow.id,
      ip,
      userAgent,
      existingRawToken,
      client,
    });

    await recordAuditEvent({
      actorUserId: userRow.id,
      action: 'LOGIN',
      documentId: null,
      status: 'SUCCESS',
      metadata: { email: userRow.email, ip: ip || null },
      client,
    });

    return { rawToken, csrfToken };
  });

  return {
    user: {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      role: userRow.role,
      created_at: userRow.created_at,
    },
    rawToken: sessionResult.rawToken,
    csrfToken: sessionResult.csrfToken,
  };
}

export async function logoutUser({ sessionId, userId, ip }) {
  await withTransaction(async (client) => {
    await client.query(
      'UPDATE sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL',
      [sessionId]
    );

    await recordAuditEvent({
      actorUserId: userId,
      action: 'LOGOUT',
      documentId: null,
      status: 'SUCCESS',
      metadata: { ip: ip || null },
      client,
    });
  });
}
