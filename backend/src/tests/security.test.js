import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { runMigrations } from '../migrations/migrate.js';
import { query, closePool } from '../config/database.js';
import { cleanupTestStorage } from '../config/storage.js';
import { verifyAuditChain } from '../services/auditService.js';

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');

async function registerUser({ name, email, password = 'SecurePassword123' }) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name, email, password });
  expect(res.status).toBe(201);
  return {
    agent,
    user: res.body.user,
    csrfToken: res.body.csrfToken,
    cookie: res.headers['set-cookie']?.[0]?.split(';')[0],
  };
}

describe('TrustVault End-to-End Security Test Suite (18 Required Scenarios)', () => {
  let alice;
  let bob;
  let charlie;
  let david;
  let docId;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SESSION_SECRET = 'test-suite-session-secret-minimum-32-characters';
    await runMigrations();

    alice = await registerUser({ name: 'Alice Owner', email: 'alice@trustvault.test' });
    bob = await registerUser({ name: 'Bob Viewer', email: 'bob@trustvault.test' });
    charlie = await registerUser({ name: 'Charlie Downloader', email: 'charlie@trustvault.test' });
    david = await registerUser({ name: 'David Unauthorised', email: 'david@trustvault.test' });
  });

  afterAll(async () => {
    await cleanupTestStorage();
    await closePool();
  });

  it('TEST 1: Alice uploads a private document; Bob, Charlie and David cannot access it', async () => {
    const uploadRes = await alice.agent
      .post('/api/documents/upload')
      .set('X-CSRF-Token', alice.csrfToken)
      .attach('file', PDF_BYTES, { filename: 'board-minutes.pdf', contentType: 'application/pdf' });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.document.fileName).toBe('board-minutes.pdf');
    expect(uploadRes.body.document.storageKey).toBeUndefined();
    docId = uploadRes.body.document.id;

    for (const actor of [bob, charlie, david]) {
      const metaRes = await actor.agent.get(`/api/documents/${docId}`);
      expect(metaRes.status).toBe(403);

      const viewRes = await actor.agent.get(`/api/documents/${docId}/view`);
      expect(viewRes.status).toBe(403);

      const dlRes = await actor.agent.get(`/api/documents/${docId}/download`);
      expect(dlRes.status).toBe(403);
    }
  });

  it('TEST 2: Alice shares a document with Bob using VIEW permission; Bob can view it', async () => {
    const shareRes = await alice.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: bob.user.email, permission: 'VIEW' });

    expect(shareRes.status).toBe(200);
    expect(shareRes.body.share.permission).toBe('VIEW');

    const viewRes = await bob.agent.get(`/api/documents/${docId}/view`);
    expect(viewRes.status).toBe(200);
    expect(viewRes.headers['content-disposition']).toContain('inline');
    expect(viewRes.headers['cache-control']).toContain('no-store');
    expect(Buffer.compare(viewRes.body, PDF_BYTES)).toBe(0);
  });

  it('TEST 3: Bob attempts to download a view-only document; server returns HTTP 403', async () => {
    const dlRes = await bob.agent.get(`/api/documents/${docId}/download`);
    expect(dlRes.status).toBe(403);
  });

  it('TEST 4: Alice shares a document with Charlie using DOWNLOAD permission; Charlie can view and download it', async () => {
    const shareRes = await alice.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: charlie.user.email, permission: 'DOWNLOAD' });

    expect(shareRes.status).toBe(200);
    expect(shareRes.body.share.permission).toBe('DOWNLOAD');

    const viewRes = await charlie.agent.get(`/api/documents/${docId}/view`);
    expect(viewRes.status).toBe(200);

    const dlRes = await charlie.agent.get(`/api/documents/${docId}/download`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['content-disposition']).toContain('attachment');
    expect(Buffer.compare(dlRes.body, PDF_BYTES)).toBe(0);
  });

  it('TEST 5: David changes the document ID in an API request; server denies access', async () => {
    const fakeUuid = '11111111-2222-4333-8444-555555555555';
    const fakeRes = await david.agent.get(`/api/documents/${fakeUuid}/view`);
    expect(fakeRes.status).toBe(404);

    const realDocAsDavid = await david.agent.get(`/api/documents/${docId}/view`);
    expect(realDocAsDavid.status).toBe(403);

    const malformedId = await david.agent.get('/api/documents/not-a-uuid/view');
    expect(malformedId.status).toBe(404);
  });

  it('TEST 6: David directly calls the download endpoint; server denies access', async () => {
    const dlRes = await david.agent.get(`/api/documents/${docId}/download`);
    expect(dlRes.status).toBe(403);
  });

  it("TEST 7: Bob attempts to share Alice's document; server denies access", async () => {
    const res = await bob.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', bob.csrfToken)
      .send({ email: david.user.email, permission: 'VIEW' });

    expect(res.status).toBe(403);
  });

  it("TEST 8: Bob attempts to revoke another user's access; server denies access", async () => {
    const res = await bob.agent
      .delete(`/api/documents/${docId}/shares/${charlie.user.id}`)
      .set('X-CSRF-Token', bob.csrfToken);

    expect(res.status).toBe(403);

    // Charlie's access must still work
    const charlieCheck = await charlie.agent.get(`/api/documents/${docId}/download`);
    expect(charlieCheck.status).toBe(200);
  });

  it("TEST 9: Alice revokes Bob's access; Bob immediately loses access through view and download endpoints", async () => {
    const revokeRes = await alice.agent
      .delete(`/api/documents/${docId}/shares/${bob.user.id}`)
      .set('X-CSRF-Token', alice.csrfToken);

    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.share.permission).toBe('NO_ACCESS');
    expect(revokeRes.body.share.revokedAt).toBeTruthy();

    const viewAfter = await bob.agent.get(`/api/documents/${docId}/view`);
    expect(viewAfter.status).toBe(403);

    const dlAfter = await bob.agent.get(`/api/documents/${docId}/download`);
    expect(dlAfter.status).toBe(403);
  });

  it('TEST 10: Bob attempts to reuse an old document ID or previous access reference; server denies access', async () => {
    const metaRes = await bob.agent.get(`/api/documents/${docId}`);
    expect(metaRes.status).toBe(403);

    const viewRes = await bob.agent.get(`/api/documents/${docId}/view`);
    expect(viewRes.status).toBe(403);

    const sharesRes = await bob.agent.get(`/api/documents/${docId}/shares`);
    expect(sharesRes.status).toBe(403);
  });

  it("TEST 11: A user cannot read another owner's audit history", async () => {
    // Explicit filter on Alice's doc by Bob or David must return 403
    const bobFiltered = await bob.agent.get(`/api/audit?documentId=${docId}`);
    expect(bobFiltered.status).toBe(403);

    const davidFiltered = await david.agent.get(`/api/audit?documentId=${docId}`);
    expect(davidFiltered.status).toBe(403);

    // General audit query by Bob must NOT contain any entries for Alice's document
    const bobGeneral = await bob.agent.get('/api/audit');
    expect(bobGeneral.status).toBe(200);
    const leaked = bobGeneral.body.logs.filter((l) => l.documentId === docId);
    expect(leaked).toHaveLength(0);

    // Owner Alice CAN read full audit history for her document
    const aliceAudit = await alice.agent.get(`/api/audit?documentId=${docId}`);
    expect(aliceAudit.status).toBe(200);
    expect(aliceAudit.body.logs.length).toBeGreaterThanOrEqual(4);
  });

  it('TEST 12: Audit records cannot be updated or deleted through the application or SQL role triggers', async () => {
    const aliceAudit = await alice.agent.get(`/api/audit?documentId=${docId}`);
    const targetAuditId = aliceAudit.body.logs[0].id;

    // No update/delete endpoints exist in Express
    const putRes = await alice.agent
      .put(`/api/audit/${targetAuditId}`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ action: 'TAMPER' });
    expect(putRes.status).toBe(404);

    const patchRes = await alice.agent
      .patch(`/api/audit/${targetAuditId}`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ action: 'TAMPER' });
    expect(patchRes.status).toBe(404);

    const delRes = await alice.agent
      .delete(`/api/audit/${targetAuditId}`)
      .set('X-CSRF-Token', alice.csrfToken);
    expect(delRes.status).toBe(404);

    // DB triggers also block UPDATE / DELETE
    await expect(
      query('UPDATE audit_logs SET action = $1 WHERE id = $2', ['TAMPER', targetAuditId])
    ).rejects.toThrow(/append-only/i);

    await expect(
      query('DELETE FROM audit_logs WHERE id = $1', [targetAuditId])
    ).rejects.toThrow(/append-only/i);
  });

  it('TEST 14: Successful upload, share, revoke, view, download and login actions each generate exactly one audit entry', async () => {
    const eve = await registerUser({ name: 'Eve Counter', email: 'eve@trustvault.test' });
    const frank = await registerUser({ name: 'Frank Recipient', email: 'frank@trustvault.test' });

    // Login Eve (1 LOGIN)
    const loginRes = await eve.agent.post('/api/auth/login').send({
      email: eve.user.email,
      password: 'SecurePassword123',
    });
    expect(loginRes.status).toBe(200);
    const eveCsrf = loginRes.body.csrfToken;

    // Upload (1 UPLOAD)
    const upRes = await eve.agent
      .post('/api/documents/upload')
      .set('X-CSRF-Token', eveCsrf)
      .attach('file', PDF_BYTES, { filename: 'audit-count.pdf', contentType: 'application/pdf' });
    expect(upRes.status).toBe(201);
    const eveDocId = upRes.body.document.id;

    // Share with Frank (1 SHARE)
    const shRes = await eve.agent
      .post(`/api/documents/${eveDocId}/share`)
      .set('X-CSRF-Token', eveCsrf)
      .send({ email: frank.user.email, permission: 'DOWNLOAD' });
    expect(shRes.status).toBe(200);

    // View as Frank (1 VIEW)
    const vwRes = await frank.agent.get(`/api/documents/${eveDocId}/view`);
    expect(vwRes.status).toBe(200);

    // Download as Frank (1 DOWNLOAD)
    const dlRes = await frank.agent.get(`/api/documents/${eveDocId}/download`);
    expect(dlRes.status).toBe(200);

    // Revoke Frank (1 REVOKE)
    const rvRes = await eve.agent
      .delete(`/api/documents/${eveDocId}/shares/${frank.user.id}`)
      .set('X-CSRF-Token', eveCsrf);
    expect(rvRes.status).toBe(200);

    // Verify exact counts
    const docAuditRes = await query(
      'SELECT action, COUNT(*)::int AS cnt FROM audit_logs WHERE document_id = $1 AND status = $2 GROUP BY action',
      [eveDocId, 'SUCCESS']
    );
    const counts = Object.fromEntries(docAuditRes.rows.map((r) => [r.action, r.cnt]));
    expect(counts).toEqual({
      UPLOAD: 1,
      SHARE: 1,
      VIEW: 1,
      DOWNLOAD: 1,
      REVOKE: 1,
    });

    const loginCountRes = await query(
      'SELECT COUNT(*)::int AS cnt FROM audit_logs WHERE actor_user_id = $1 AND action = $2 AND status = $3',
      [eve.user.id, 'LOGIN', 'SUCCESS']
    );
    expect(loginCountRes.rows[0].cnt).toBe(1);
  });

  it('TEST 15: Unauthenticated users cannot access protected APIs', async () => {
    const unauth = request(app);
    expect((await unauth.get('/api/auth/me')).status).toBe(401);
    expect((await unauth.get('/api/documents/owned')).status).toBe(401);
    expect((await unauth.get('/api/documents/shared-with-me')).status).toBe(401);
    expect((await unauth.get(`/api/documents/${docId}/view`)).status).toBe(401);
    expect((await unauth.get(`/api/documents/${docId}/download`)).status).toBe(401);
    expect((await unauth.post(`/api/documents/${docId}/share`).send({ email: bob.user.email, permission: 'VIEW' })).status).toBe(401);
    expect((await unauth.get('/api/audit')).status).toBe(401);
    expect((await unauth.get('/api/audit/verify')).status).toBe(401);
    expect((await unauth.get('/api/users/search?q=bob')).status).toBe(401);
  });

  it("TEST 16: A user cannot delete another owner's document", async () => {
    for (const actor of [bob, charlie, david]) {
      const delRes = await actor.agent
        .delete(`/api/documents/${docId}`)
        .set('X-CSRF-Token', actor.csrfToken);
      expect(delRes.status).toBe(403);
    }

    // Document still exists for Alice
    const ownerCheck = await alice.agent.get(`/api/documents/${docId}`);
    expect(ownerCheck.status).toBe(200);
  });

  it('TEST 17: Revocation and simultaneous access requests are handled safely', async () => {
    // Re-share with Bob for concurrent race test
    const shareRes = await alice.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: bob.user.email, permission: 'DOWNLOAD' });
    expect(shareRes.status).toBe(200);

    // Fire simultaneous view/download requests alongside immediate revocation
    const [r1, r2, revokeRes, r3, r4] = await Promise.all([
      bob.agent.get(`/api/documents/${docId}/view`),
      bob.agent.get(`/api/documents/${docId}/download`),
      alice.agent
        .delete(`/api/documents/${docId}/shares/${bob.user.id}`)
        .set('X-CSRF-Token', alice.csrfToken),
      bob.agent.get(`/api/documents/${docId}/view`),
      bob.agent.get(`/api/documents/${docId}/download`),
    ]);

    expect(revokeRes.status).toBe(200);
    for (const res of [r1, r2, r3, r4]) {
      expect([200, 403]).toContain(res.status);
    }

    // Any request AFTER revocation settles must strictly be 403
    const postRevokeView = await bob.agent.get(`/api/documents/${docId}/view`);
    const postRevokeDownload = await bob.agent.get(`/api/documents/${docId}/download`);
    expect(postRevokeView.status).toBe(403);
    expect(postRevokeDownload.status).toBe(403);

    // Hash chain must still be completely valid despite concurrent writes
    const verifyRes = await alice.agent.get('/api/audit/verify');
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.verification.valid).toBe(true);
  });

  it('TEST 18: A logged-out user cannot reuse a previous session', async () => {
    const tempUser = await registerUser({
      name: 'Logout Test User',
      email: 'logout-reuse@trustvault.test',
    });

    const capturedCookie = tempUser.cookie;
    expect(capturedCookie).toBeTruthy();

    const logoutRes = await tempUser.agent
      .post('/api/auth/logout')
      .set('X-CSRF-Token', tempUser.csrfToken);
    expect(logoutRes.status).toBe(200);

    // Replay captured cookie directly
    const replayMe = await request(app).get('/api/auth/me').set('Cookie', capturedCookie);
    expect(replayMe.status).toBe(401);

    const replayDocs = await request(app)
      .get('/api/documents/owned')
      .set('Cookie', capturedCookie);
    expect(replayDocs.status).toBe(401);
  });

  it('EXTRA: Rejects disguised malicious upload, self-sharing, and missing CSRF token', async () => {
    // Disguised HTML uploaded with .pdf extension
    const htmlDisguisedAsPdf = Buffer.from('<html><script>alert(1)</script></html>');
    const badUpload = await alice.agent
      .post('/api/documents/upload')
      .set('X-CSRF-Token', alice.csrfToken)
      .attach('file', htmlDisguisedAsPdf, { filename: 'evil.pdf', contentType: 'application/pdf' });
    expect(badUpload.status).toBe(400);

    // Self-sharing rejected
    const selfShare = await alice.agent
      .post(`/api/documents/${docId}/share`)
      .set('X-CSRF-Token', alice.csrfToken)
      .send({ email: alice.user.email, permission: 'VIEW' });
    expect(selfShare.status).toBe(400);

    // Missing CSRF token rejected
    const noCsrf = await alice.agent
      .post(`/api/documents/${docId}/share`)
      .send({ email: bob.user.email, permission: 'VIEW' });
    expect(noCsrf.status).toBe(403);

    // Dashboard stats & user search work with real DB values
    const dashRes = await alice.agent.get('/api/documents/dashboard');
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.stats.totalOwned).toBeGreaterThanOrEqual(1);

    const searchRes = await alice.agent.get('/api/users/search?q=bob');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.users.some((u) => u.email === bob.user.email)).toBe(true);
    expect(searchRes.body.users[0].password_hash).toBeUndefined();

    // Owner deleting document removes document but preserves audit history
    const preDeleteAuditCount = (await alice.agent.get(`/api/audit?documentId=${docId}`)).body.logs.length;
    const ownerDelRes = await alice.agent
      .delete(`/api/documents/${docId}`)
      .set('X-CSRF-Token', alice.csrfToken);
    expect(ownerDelRes.status).toBe(200);

    const postDeleteGet = await alice.agent.get(`/api/documents/${docId}`);
    expect(postDeleteGet.status).toBe(404);

    const postDeleteAudit = await alice.agent.get(`/api/audit?documentId=${docId}`);
    expect(postDeleteAudit.status).toBe(200);
    expect(postDeleteAudit.body.logs.length).toBe(preDeleteAuditCount + 1);
  });

  it('TEST 13: Audit-chain verification detects modified or deleted records', async () => {
    // Chain must start valid
    const cleanCheck = await verifyAuditChain();
    expect(cleanCheck.valid).toBe(true);

    // Simulate privileged DB-level tampering (bypassing trigger as DB admin) to prove verification catches tampering
    await query('DROP TRIGGER trg_audit_logs_no_update ON audit_logs');
    await query('DROP TRIGGER trg_audit_logs_no_delete ON audit_logs');

    const firstRow = await query('SELECT seq, action FROM audit_logs ORDER BY seq ASC LIMIT 1');
    const targetSeq = firstRow.rows[0].seq;
    const originalAction = firstRow.rows[0].action;

    // 1. Modify a record
    await query('UPDATE audit_logs SET action = $1 WHERE seq = $2', ['FORGED_ACTION', targetSeq]);
    const modifiedCheck = await alice.agent.get('/api/audit/verify');
    expect(modifiedCheck.status).toBe(200);
    expect(modifiedCheck.body.verification.valid).toBe(false);
    expect(modifiedCheck.body.verification.brokenAtSeq).toBe(Number(targetSeq));
    expect(modifiedCheck.body.verification.reason).toMatch(/modified/i);

    // Restore original action, then test deletion detection
    await query('UPDATE audit_logs SET action = $1 WHERE seq = $2', [originalAction, targetSeq]);
    const restoredCheck = await verifyAuditChain();
    expect(restoredCheck.valid).toBe(true);

    // 2. Delete a middle record
    const secondRow = await query('SELECT seq FROM audit_logs ORDER BY seq ASC OFFSET 1 LIMIT 1');
    await query('DELETE FROM audit_logs WHERE seq = $1', [secondRow.rows[0].seq]);

    const deletedCheck = await alice.agent.get('/api/audit/verify');
    expect(deletedCheck.status).toBe(200);
    expect(deletedCheck.body.verification.valid).toBe(false);
    expect(deletedCheck.body.verification.reason).toMatch(/deletion|mismatch/i);
  });
});
