import crypto from 'node:crypto';
import { query, withTransaction } from '../config/database.js';

export const GENESIS_HASH = '0'.repeat(64);

/**
 * Recursively sorts object keys so JSON serialization is deterministic
 * regardless of PostgreSQL JSONB key ordering.
 */
export function canonicalizeValue(value) {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (typeof value === 'object') {
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      const v = value[key];
      if (v !== undefined) {
        sorted[key] = canonicalizeValue(v);
      }
    }
    return sorted;
  }
  return value;
}

export function canonicalStringify(value) {
  return JSON.stringify(canonicalizeValue(value));
}

export function computeAuditHash({
  id,
  actorUserId,
  action,
  documentId,
  status,
  createdAt,
  metadata,
  previousHash,
}) {
  const normalizedTimestamp = new Date(createdAt).toISOString();
  const payload = canonicalStringify({
    id,
    actorUserId: actorUserId || null,
    action,
    documentId: documentId || null,
    status: status || 'SUCCESS',
    createdAt: normalizedTimestamp,
    metadata: metadata || {},
    previousHash,
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

/**
 * Appends a single tamper-evident audit entry inside a serialized lock.
 * Accepts an optional transaction `client` so audit creation participates
 * atomically in the caller's database transaction.
 */
export async function recordAuditEvent({
  actorUserId = null,
  action,
  documentId = null,
  status = 'SUCCESS',
  metadata = {},
  client = null,
}) {
  const execute = async (txClient) => {
    // Lock singleton chain head row to serialize concurrent hash-chain writes
    const lockRes = await txClient.query(
      'SELECT last_seq, last_hash FROM audit_chain_lock WHERE id = 1 FOR UPDATE'
    );
    if (lockRes.rowCount !== 1) {
      throw new Error('Audit chain lock row is missing');
    }

    const previousHash = lockRes.rows[0].last_hash;
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const safeMetadata = canonicalizeValue(metadata || {});

    const currentHash = computeAuditHash({
      id,
      actorUserId,
      action,
      documentId,
      status,
      createdAt,
      metadata: safeMetadata,
      previousHash,
    });

    const insertRes = await txClient.query(
      `INSERT INTO audit_logs
        (id, actor_user_id, action, document_id, status, created_at, metadata, previous_hash, current_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
       RETURNING seq, id, actor_user_id, action, document_id, status, created_at, metadata, previous_hash, current_hash`,
      [
        id,
        actorUserId,
        action,
        documentId,
        status,
        createdAt,
        JSON.stringify(safeMetadata),
        previousHash,
        currentHash,
      ]
    );

    const inserted = insertRes.rows[0];

    await txClient.query(
      'UPDATE audit_chain_lock SET last_seq = $1, last_hash = $2 WHERE id = 1',
      [inserted.seq, currentHash]
    );

    return inserted;
  };

  if (client) {
    return execute(client);
  }
  return withTransaction(execute);
}

/**
 * Verifies the entire SHA-256 hash chain from genesis to the current head.
 * Detects modified fields, reordered entries, middle deletions, and tail deletions.
 */
export async function verifyAuditChain() {
  const [logsRes, lockRes] = await Promise.all([
    query(
      `SELECT seq, id, actor_user_id, action, document_id, status, created_at, metadata, previous_hash, current_hash
       FROM audit_logs
       ORDER BY seq ASC`
    ),
    query('SELECT last_seq, last_hash FROM audit_chain_lock WHERE id = 1'),
  ]);

  const rows = logsRes.rows;
  const lockHead = lockRes.rows[0];
  let expectedPreviousHash = GENESIS_HASH;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];

    if (row.previous_hash !== expectedPreviousHash) {
      return {
        valid: false,
        totalEntries: rows.length,
        verifiedEntries: i,
        brokenAtSeq: Number(row.seq),
        brokenAtId: row.id,
        reason: 'Previous hash link mismatch (possible deletion or reordering)',
      };
    }

    const expectedCurrentHash = computeAuditHash({
      id: row.id,
      actorUserId: row.actor_user_id,
      action: row.action,
      documentId: row.document_id,
      status: row.status,
      createdAt: row.created_at,
      metadata: row.metadata,
      previousHash: row.previous_hash,
    });

    if (row.current_hash !== expectedCurrentHash) {
      return {
        valid: false,
        totalEntries: rows.length,
        verifiedEntries: i,
        brokenAtSeq: Number(row.seq),
        brokenAtId: row.id,
        reason: 'Current hash mismatch (record content was modified)',
      };
    }

    expectedPreviousHash = row.current_hash;
  }

  if (lockHead) {
    const lastRow = rows[rows.length - 1];
    const headSeq = lastRow ? String(lastRow.seq) : '0';
    const headHash = lastRow ? lastRow.current_hash : GENESIS_HASH;

    if (String(lockHead.last_seq) !== headSeq || lockHead.last_hash !== headHash) {
      return {
        valid: false,
        totalEntries: rows.length,
        verifiedEntries: rows.length,
        brokenAtSeq: Number(lockHead.last_seq),
        brokenAtId: null,
        reason: 'Chain head mismatch with audit_chain_lock (possible tail deletion or truncation)',
      };
    }
  }

  return {
    valid: true,
    totalEntries: rows.length,
    verifiedEntries: rows.length,
    brokenAtSeq: null,
    brokenAtId: null,
    headHash: expectedPreviousHash,
    reason: null,
  };
}
