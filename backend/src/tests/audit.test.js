import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { runMigrations } from '../migrations/migrate.js';
import { query, closePool } from '../config/database.js';
import { cleanupTestStorage } from '../config/storage.js';
import { verifyAuditChain } from '../services/auditService.js';

const PDF_BYTES = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n'
);

async function registerActor(name, email) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    name,
    email,
    password: 'Password123',
  });
  expect(res.status).toBe(201);
  return { agent, user: res.body.user, csrfToken: res.body.csrfToken };
}

describe('Tamper-Evident Audit Logging', () => {
  let owner;
  let otherUser;
  let docId;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SESSION_SECRET = 'test-audit-session-secret-minimum-32-chars';
    await runMigrations();

    owner = await registerActor('Audit Owner', 'audit-owner@trustvault.test');
    otherUser = await registerActor('Audit Other', 'audit-other@trustvault.test');

    const uploadRes = await owner.agent
      .post('/api/documents/upload')
      .set('X-CSRF-Token', owner.csrfToken)
      .attach('file', PDF_BYTES, { filename: 'ledger.pdf', contentType: 'application/pdf' });
    expect(uploadRes.status).toBe(201);
    docId = uploadRes.body.document.id;
  });

  afterAll(async () => {
    await cleanupTestStorage();
    await closePool();
  });

  it('scopes document audit logs to owner and verifies intact SHA-256 hash chain', async () => {
    const ownerLogs = await owner.agent.get(`/api/audit?documentId=${docId}`);
    expect(ownerLogs.status).toBe(200);
    expect(ownerLogs.body.logs.some((l) => l.action === 'UPLOAD')).toBe(true);

    const otherLogs = await otherUser.agent.get(`/api/audit?documentId=${docId}`);
    expect(otherLogs.status).toBe(403);

    const verifyRes = await owner.agent.get('/api/audit/verify');
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.verification.valid).toBe(true);

    const directVerify = await verifyAuditChain();
    expect(directVerify.valid).toBe(true);
  });

  it('restricts /api/audit/admin-overview to ADMIN role and allows promoted admin', async () => {
    const denied = await otherUser.agent.get('/api/audit/admin-overview');
    expect(denied.status).toBe(403);

    await query("UPDATE users SET role = 'ADMIN' WHERE id = $1", [owner.user.id]);
    const allowed = await owner.agent.get('/api/audit/admin-overview');
    expect(allowed.status).toBe(200);
    expect(allowed.body.stats.totalUsers).toBeGreaterThanOrEqual(2);
    expect(allowed.body.verification.valid).toBe(true);
  });

  it('rejects UPDATE and DELETE at the database trigger layer', async () => {
    await expect(query("UPDATE audit_logs SET action = 'TAMPERED' WHERE seq = 1")).rejects.toThrow(
      /append-only/i
    );
    await expect(query('DELETE FROM audit_logs WHERE seq = 1')).rejects.toThrow(/append-only/i);
  });
});
