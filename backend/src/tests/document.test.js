import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { runMigrations } from '../migrations/migrate.js';
import { closePool } from '../config/database.js';
import { cleanupTestStorage } from '../config/storage.js';

const PDF_BYTES = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n'
);

async function createAuthedUser(email) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    name: 'Doc Tester',
    email,
    password: 'Password123',
  });
  expect(res.status).toBe(201);
  return { agent, csrfToken: res.body.csrfToken };
}

describe('Documents API', () => {
  let owner;
  let otherUser;
  let uploadedId;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SESSION_SECRET = 'test-doc-session-secret-minimum-32-chars';
    await runMigrations();
    owner = await createAuthedUser('doc-owner@trustvault.test');
    otherUser = await createAuthedUser('doc-other@trustvault.test');
  });

  afterAll(async () => {
    await cleanupTestStorage();
    await closePool();
  });

  it('rejects unauthenticated upload and uploads valid PDF privately for owner', async () => {
    const unauth = await request(app)
      .post('/api/documents/upload')
      .attach('file', PDF_BYTES, { filename: 'secret.pdf', contentType: 'application/pdf' });
    expect(unauth.status).toBe(401);

    const uploadRes = await owner.agent
      .post('/api/documents/upload')
      .set('X-CSRF-Token', owner.csrfToken)
      .attach('file', PDF_BYTES, { filename: 'secret.pdf', contentType: 'application/pdf' });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.document.fileName).toBe('secret.pdf');
    expect(uploadRes.body.document.storageKey).toBeUndefined();
    uploadedId = uploadRes.body.document.id;
  });

  it('rejects disguised HTML file uploaded with .pdf extension', async () => {
    const htmlPayload = Buffer.from('<!doctype html><html><script>alert(1)</script></html>');
    const badRes = await owner.agent
      .post('/api/documents/upload')
      .set('X-CSRF-Token', owner.csrfToken)
      .attach('file', htmlPayload, { filename: 'evil.pdf', contentType: 'application/pdf' });
    expect(badRes.status).toBe(400);
  });

  it('allows owner to view/download with no-store headers, blocks non-owner, and deletes cleanly', async () => {
    const viewRes = await owner.agent.get(`/api/documents/${uploadedId}/view`);
    expect(viewRes.status).toBe(200);
    expect(viewRes.headers['cache-control']).toContain('no-store');

    const dlRes = await owner.agent.get(`/api/documents/${uploadedId}/download`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['content-disposition']).toContain('attachment');

    const otherView = await otherUser.agent.get(`/api/documents/${uploadedId}/view`);
    expect(otherView.status).toBe(403);

    const verifyOwner = await owner.agent.get(`/api/documents/${uploadedId}/verify`);
    expect(verifyOwner.status).toBe(200);
    expect(verifyOwner.body.verification.valid).toBe(true);
    expect(verifyOwner.body.verification.computedChecksum).toBe(
      verifyOwner.body.verification.expectedChecksum
    );

    const verifyOther = await otherUser.agent.get(`/api/documents/${uploadedId}/verify`);
    expect(verifyOther.status).toBe(403);

    const delRes = await owner.agent
      .delete(`/api/documents/${uploadedId}`)
      .set('X-CSRF-Token', owner.csrfToken);
    expect(delRes.status).toBe(200);

    const afterDelete = await owner.agent.get(`/api/documents/${uploadedId}`);
    expect(afterDelete.status).toBe(404);
  });
});
