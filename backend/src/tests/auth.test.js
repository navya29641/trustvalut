import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { runMigrations } from '../migrations/migrate.js';
import { query, closePool } from '../config/database.js';

describe('Phase 3: Authentication, Sessions & CSRF', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SESSION_SECRET = 'test-session-secret-at-least-32-chars-long';
    await runMigrations();
  });

  afterAll(async () => {
    await closePool();
  });

  it('registers user with Argon2id hash, prevents duplicate emails, regenerates session on login, enforces CSRF, and invalidates session on logout', async () => {
    const agent = request.agent(app);

    // Register
    const regRes = await agent.post('/api/auth/register').send({
      name: 'Phase3 User',
      email: 'phase3@trustvault.test',
      password: 'Password123',
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.email).toBe('phase3@trustvault.test');
    expect(regRes.body.user.password_hash).toBeUndefined();
    expect(regRes.body.csrfToken).toBeTruthy();

    // Check cookie flags
    const setCookieHeader = regRes.headers['set-cookie']?.join('; ') || '';
    expect(setCookieHeader).toContain('HttpOnly');

    // Duplicate email rejected
    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Duplicate',
      email: 'PHASE3@trustvault.test',
      password: 'Password123',
    });
    expect(dupRes.status).toBe(409);

    // Verify password hashed with argon2id in DB
    const dbUser = await query('SELECT password_hash FROM users WHERE email = $1', [
      'phase3@trustvault.test',
    ]);
    expect(dbUser.rows[0].password_hash).toMatch(/^\$argon2id\$/);

    // Failed login returns generic error and logs without password
    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'phase3@trustvault.test',
      password: 'WrongPassword999',
    });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.error).toBe('Invalid email or password');

    const failedAudit = await query(
      `SELECT metadata FROM audit_logs WHERE action = 'LOGIN_FAILED' ORDER BY seq DESC LIMIT 1`
    );
    expect(JSON.stringify(failedAudit.rows[0].metadata)).not.toContain('WrongPassword999');

    // Login regenerates session and revokes previous cookie
    const oldCookie = regRes.headers['set-cookie'][0].split(';')[0];
    const loginRes = await agent.post('/api/auth/login').send({
      email: 'phase3@trustvault.test',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(200);
    const newCsrf = loginRes.body.csrfToken;
    expect(newCsrf).toBeTruthy();

    // Old session cookie should no longer work
    const oldCookieCheck = await request(app)
      .get('/api/auth/me')
      .set('Cookie', oldCookie);
    expect(oldCookieCheck.status).toBe(401);

    // Missing CSRF token on logout is rejected
    const noCsrfLogout = await agent.post('/api/auth/logout');
    expect(noCsrfLogout.status).toBe(403);

    // Valid CSRF token logs out and invalidates session
    const logoutRes = await agent
      .post('/api/auth/logout')
      .set('X-CSRF-Token', newCsrf);
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);
  });

  it('lists active sessions and revokes other sessions while keeping current session active', async () => {
    const email = 'sessions-test@trustvault.test';
    const agent1 = request.agent(app);
    const agent2 = request.agent(app);

    const reg = await agent1.post('/api/auth/register').send({
      name: 'Session Tester',
      email,
      password: 'Password123',
    });
    expect(reg.status).toBe(201);

    const login2 = await agent2.post('/api/auth/login').send({
      email,
      password: 'Password123',
    });
    expect(login2.status).toBe(200);

    const listRes = await agent2.get('/api/auth/sessions');
    expect(listRes.status).toBe(200);
    expect(listRes.body.sessions.length).toBeGreaterThanOrEqual(2);
    expect(listRes.body.sessions.some((s) => s.isCurrent)).toBe(true);

    const revokeOthers = await agent2
      .post('/api/auth/sessions/revoke-others')
      .set('X-CSRF-Token', login2.body.csrfToken);
    expect(revokeOthers.status).toBe(200);
    expect(revokeOthers.body.revokedCount).toBeGreaterThanOrEqual(1);

    expect((await agent1.get('/api/auth/me')).status).toBe(401);
    expect((await agent2.get('/api/auth/me')).status).toBe(200);
  });
});
