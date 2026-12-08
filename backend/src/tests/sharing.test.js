import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { runMigrations } from '../migrations/migrate.js';
import { closePool } from '../config/database.js';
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

describe('Sharing & Permission Enforcement', () => {
  let owner;
  let viewer;
  let downloader;
  let docId;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SESSION_SECRET = 'test-sharing-session-secret-minimum-32-chars';
    await runMigrations();

    owner = await registerActor('Share Owner', 'share-owner@trustvault.test');
    viewer = await registerActor('Share Viewer', 'share-viewer@trustvault.test');
    downloader = await registerActor('Share Downloader', 'share-dl@trustvault.test');

    const uploadRes = await owner.agent
      .post('/api/documents/upload')
      .set('X-CSRF-Token', owner.csrfToken)
      .attach('file', PDF_BYTES, { filename: 'policy.pdf', contentType: 'application/pdf' });
    expect(uploadRes.status).toBe(201);
    docId = uploadRes.body.document.id;
  });

  afterAll(async () => {
    await cleanupTestStorage();
    await closePool();
  });

  it('enforces VIEW vs DOWNLOAD permissions and blocks non-owner sharing', async () => {
    const shareView = await owner.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ email: viewer.user.email, permission: 'VIEW' });
    expect(shareView.status).toBe(200);

    const viewOk = await viewer.agent.get(`/api/documents/${docId}/view`);
    expect(viewOk.status).toBe(200);

    const dlForbidden = await viewer.agent.get(`/api/documents/${docId}/download`);
    expect(dlForbidden.status).toBe(403);

    // Non-owner cannot share the document
    const nonOwnerShare = await viewer.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', viewer.csrfToken)
      .send({ email: downloader.user.email, permission: 'DOWNLOAD' });
    expect(nonOwnerShare.status).toBe(403);

    // Owner grants DOWNLOAD to downloader
    const shareDl = await owner.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ email: downloader.user.email, permission: 'DOWNLOAD' });
    expect(shareDl.status).toBe(200);

    const dlOk = await downloader.agent.get(`/api/documents/${docId}/download`);
    expect(dlOk.status).toBe(200);
  });
});
