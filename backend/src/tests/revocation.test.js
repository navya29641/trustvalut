import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { runMigrations } from '../migrations/migrate.js';
import { query, closePool } from '../config/database.js';
import { cleanupTestStorage } from '../config/storage.js';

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

describe('Immediate Access Revocation', () => {
  let owner;
  let recipient;
  let docId;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SESSION_SECRET = 'test-revocation-session-secret-minimum-32';
    await runMigrations();

    owner = await registerActor('Revoke Owner', 'revoke-owner@trustvault.test');
    recipient = await registerActor('Revoke Recipient', 'revoke-recipient@trustvault.test');

    const uploadRes = await owner.agent
      .post('/api/documents/upload')
      .set('X-CSRF-Token', owner.csrfToken)
      .attach('file', PDF_BYTES, { filename: 'contract.pdf', contentType: 'application/pdf' });
    expect(uploadRes.status).toBe(201);
    docId = uploadRes.body.document.id;
  });

  afterAll(async () => {
    await cleanupTestStorage();
    await closePool();
  });

  it('immediately blocks view and download after owner revokes recipient access', async () => {
    const shareRes = await owner.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ email: recipient.user.email, permission: 'DOWNLOAD' });
    expect(shareRes.status).toBe(200);

    expect((await recipient.agent.get(`/api/documents/${docId}/view`)).status).toBe(200);
    expect((await recipient.agent.get(`/api/documents/${docId}/download`)).status).toBe(200);

    const revokeRes = await owner.agent
      .delete(`/api/documents/${docId}/shares/${recipient.user.id}`)
      .set('X-CSRF-Token', owner.csrfToken);
    expect(revokeRes.status).toBe(200);

    const dbShare = await query(
      'SELECT permission, revoked_at FROM document_shares WHERE document_id = $1 AND shared_with_user_id = $2',
      [docId, recipient.user.id]
    );
    expect(dbShare.rows[0].permission).toBe('NO_ACCESS');
    expect(dbShare.rows[0].revoked_at).not.toBeNull();

    expect((await recipient.agent.get(`/api/documents/${docId}`)).status).toBe(403);
    expect((await recipient.agent.get(`/api/documents/${docId}/view`)).status).toBe(403);
    expect((await recipient.agent.get(`/api/documents/${docId}/download`)).status).toBe(403);
  });
});
