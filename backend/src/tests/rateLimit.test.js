import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { runMigrations } from '../migrations/migrate.js';
import { closePool } from '../config/database.js';

describe('Brute-force rate limiting on authentication', () => {
  let limitedApp;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SESSION_SECRET = 'rate-limit-test-secret-minimum-32-chars';
    process.env.AUTH_RATE_LIMIT_MAX = '3';
    await runMigrations();
    const { createApp } = await import('../app.js');
    limitedApp = createApp();
  });

  afterAll(async () => {
    delete process.env.AUTH_RATE_LIMIT_MAX;
    await closePool();
  });

  it('returns HTTP 429 after exceeding allowed login attempts', async () => {
    for (let i = 0; i < 3; i++) {
      const res = await request(limitedApp).post('/api/auth/login').send({
        email: 'nobody@trustvault.test',
        password: 'WrongPassword1',
      });
      expect(res.status).toBe(401);
    }

    const blockedRes = await request(limitedApp).post('/api/auth/login').send({
      email: 'nobody@trustvault.test',
      password: 'WrongPassword1',
    });
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.body.code).toBe('RATE_LIMITED');
  });
});
