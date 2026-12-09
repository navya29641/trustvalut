import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { runMigrations } from '../migrations/migrate.js';
import { query, closePool } from '../config/database.js';
import { uploadObject, downloadObject, deleteObject, cleanupTestStorage } from '../config/storage.js';

describe('Phase 2: Database Migrations & Private Storage', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    await runMigrations();
  });

  afterAll(async () => {
    await cleanupTestStorage();
    await closePool();
  });

  it('creates all required tables and enforces append-only audit_logs triggers', async () => {
    const tablesRes = await query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`
    );
    const tableNames = tablesRes.rows.map((r) => r.table_name);
    expect(tableNames).toEqual(
      expect.arrayContaining([
        'users',
        'sessions',
        'documents',
        'document_shares',
        'document_blobs',
        'audit_logs',
        'audit_chain_lock',
      ])
    );

    // Insert an audit row and verify UPDATE and DELETE are blocked by DB triggers
    await query(
      `INSERT INTO audit_logs (action, status, metadata, previous_hash, current_hash)
       VALUES ($1, $2, $3::jsonb, $4, $5)`,
      ['TEST_INIT', 'SUCCESS', JSON.stringify({ check: true }), '0'.repeat(64), 'a'.repeat(64)]
    );

    await expect(
      query(`UPDATE audit_logs SET action = 'TAMPERED' WHERE current_hash = $1`, ['a'.repeat(64)])
    ).rejects.toThrow(/append-only/i);

    await expect(
      query(`DELETE FROM audit_logs WHERE current_hash = $1`, ['a'.repeat(64)])
    ).rejects.toThrow(/append-only/i);
  });

  it('stores, reads, and deletes objects safely while blocking path traversal', async () => {
    await expect(
      uploadObject({ key: '../etc/passwd.txt', buffer: Buffer.from('bad'), contentType: 'text/plain' })
    ).rejects.toThrow(/Invalid storage key/);

    await expect(
      uploadObject({ key: '/abs/path.txt', buffer: Buffer.from('bad'), contentType: 'text/plain' })
    ).rejects.toThrow(/Invalid storage key/);

    const key = 'docs/test-owner/safe-object-1.txt';
    await uploadObject({ key, buffer: Buffer.from('confidential-payload'), contentType: 'text/plain' });
    const data = await downloadObject({ key });
    expect(data.toString('utf8')).toBe('confidential-payload');
    await deleteObject({ key });

    // Also verify PostgreSQL BYTEA private blob storage works without Supabase
    process.env.STORAGE_DRIVER = 'postgres';
    try {
      const pgKey = 'docs/test-owner/pg-blob-object.bin';
      const payload = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
      await uploadObject({ key: pgKey, buffer: payload, contentType: 'application/pdf' });
      const downloaded = await downloadObject({ key: pgKey });
      expect(Buffer.compare(downloaded, payload)).toBe(0);
      await deleteObject({ key: pgKey });
      await expect(downloadObject({ key: pgKey })).rejects.toThrow(/Missing file/);
    } finally {
      delete process.env.STORAGE_DRIVER;
    }
  });
});
