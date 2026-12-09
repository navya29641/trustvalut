import crypto from 'node:crypto';
import { query, withTransaction } from '../config/database.js';
import { uploadObject, downloadObject, deleteObject } from '../config/storage.js';
import {
  sanitizeDisplayFilename,
  validateUploadedFileContent,
} from '../middleware/uploadMiddleware.js';
import { recordAuditEvent } from './auditService.js';
import { authorizeDocumentAccess, withAuthorizedDocumentAccess } from './accessService.js';
import { AppError } from '../middleware/errorMiddleware.js';

function formatDocumentPublic(row, extras = {}) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    fileName: row.original_filename,
    mimeType: row.mime_type,
    fileExtension: row.file_extension,
    sizeBytes: Number(row.size_bytes),
    sha256Checksum: row.sha256_checksum,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...extras,
  };
}

export async function uploadDocument({ ownerId, file, ip }) {
  const { ext, mimeType } = await validateUploadedFileContent(file);
  const displayName = sanitizeDisplayFilename(file.originalname);
  const sha256Checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');
  const storageKey = `docs/${ownerId}/${crypto.randomUUID()}.${ext}`;

  await uploadObject({
    key: storageKey,
    buffer: file.buffer,
    contentType: mimeType,
  });

  try {
    const docRow = await withTransaction(async (client) => {
      const insertRes = await client.query(
        `INSERT INTO documents
           (owner_id, original_filename, storage_key, mime_type, file_extension, size_bytes, sha256_checksum)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, owner_id, original_filename, mime_type, file_extension, size_bytes, sha256_checksum, created_at, updated_at`,
        [ownerId, displayName, storageKey, mimeType, ext, file.buffer.length, sha256Checksum]
      );
      const doc = insertRes.rows[0];

      await recordAuditEvent({
        actorUserId: ownerId,
        action: 'UPLOAD',
        documentId: doc.id,
        status: 'SUCCESS',
        metadata: {
          ownerId,
          fileName: displayName,
          mimeType,
          sizeBytes: file.buffer.length,
          sha256Checksum,
          ip: ip || null,
        },
        client,
      });

      return doc;
    });

    return formatDocumentPublic(docRow, { activeShareCount: 0 });
  } catch (err) {
    // Clean up orphaned object from private storage if DB transaction failed
    await deleteObject({ key: storageKey }).catch(() => {});
    throw err;
  }
}

export async function listOwnedDocuments(ownerId) {
  const res = await query(
    `SELECT
       d.id,
       d.owner_id,
       d.original_filename,
       d.mime_type,
       d.file_extension,
       d.size_bytes,
       d.sha256_checksum,
       d.created_at,
       d.updated_at,
       COUNT(ds.id) FILTER (
         WHERE ds.revoked_at IS NULL
           AND ds.permission IN ('VIEW', 'DOWNLOAD')
           AND (ds.expires_at IS NULL OR ds.expires_at > NOW())
       ) AS active_share_count
     FROM documents d
     LEFT JOIN document_shares ds ON ds.document_id = d.id
     WHERE d.owner_id = $1
     GROUP BY d.id
     ORDER BY d.created_at DESC`,
    [ownerId]
  );

  return res.rows.map((row) =>
    formatDocumentPublic(row, {
      activeShareCount: Number(row.active_share_count || 0),
    })
  );
}

export async function listSharedWithMeDocuments(userId) {
  const res = await query(
    `SELECT
       d.id,
       d.owner_id,
       d.original_filename,
       d.mime_type,
       d.file_extension,
       d.size_bytes,
       d.sha256_checksum,
       d.created_at,
       d.updated_at,
       u.name AS owner_name,
       u.email AS owner_email,
       ds.permission,
       ds.created_at AS shared_at,
       ds.updated_at AS share_updated_at,
       ds.revoked_at,
       ds.expires_at
     FROM document_shares ds
     INNER JOIN documents d ON d.id = ds.document_id
     INNER JOIN users u ON u.id = d.owner_id
     WHERE ds.shared_with_user_id = $1
     ORDER BY ds.updated_at DESC`,
    [userId]
  );

  return res.rows.map((row) => {
    const isRevoked = row.revoked_at !== null || row.permission === 'NO_ACCESS';
    const isExpired = !isRevoked && row.expires_at !== null && new Date(row.expires_at).getTime() <= Date.now();
    return formatDocumentPublic(row, {
      ownerName: row.owner_name,
      ownerEmail: row.owner_email,
      permission: row.permission,
      sharedAt: row.shared_at,
      revokedAt: row.revoked_at,
      expiresAt: row.expires_at,
      accessStatus: isRevoked ? 'REVOKED' : isExpired ? 'EXPIRED' : 'ACTIVE',
      canView: !isRevoked && !isExpired && (row.permission === 'VIEW' || row.permission === 'DOWNLOAD'),
      canDownload: !isRevoked && !isExpired && row.permission === 'DOWNLOAD',
    });
  });
}

export async function getDocumentDetails({ documentId, user, ip }) {
  return withAuthorizedDocumentAccess(
    { documentId, user, requiredAction: 'METADATA', ip },
    async (authz, client) => {
      const ownerRes = await client.query('SELECT name, email FROM users WHERE id = $1', [
        authz.document.owner_id,
      ]);
      const owner = ownerRes.rows[0] || {};
      return formatDocumentPublic(authz.document, {
        ownerName: owner.name || null,
        ownerEmail: owner.email || null,
        effectivePermission: authz.effectivePermission,
        accessRole: authz.accessRole,
      });
    }
  );
}

export async function accessDocumentContent({ documentId, user, mode, ip }) {
  const requiredAction = mode === 'download' ? 'DOWNLOAD' : 'VIEW';
  const auditAction = mode === 'download' ? 'DOWNLOAD' : 'VIEW';

  return withAuthorizedDocumentAccess(
    { documentId, user, requiredAction, ip },
    async (authz, client) => {
      const buffer = await downloadObject({ key: authz.document.storage_key });

      await recordAuditEvent({
        actorUserId: user.id,
        action: auditAction,
        documentId: authz.document.id,
        status: 'SUCCESS',
        metadata: {
          ownerId: authz.document.owner_id,
          fileName: authz.document.original_filename,
          accessRole: authz.accessRole,
          effectivePermission: authz.effectivePermission,
          ip: ip || null,
        },
        client,
      });

      return {
        buffer,
        document: authz.document,
      };
    }
  );
}

export async function deleteDocument({ documentId, user, ip }) {
  let storageKeyToDelete = null;

  try {
    await withTransaction(async (client) => {
      const authz = await authorizeDocumentAccess({
        documentId,
        user,
        requiredAction: 'DELETE',
        client,
      });

      storageKeyToDelete = authz.document.storage_key;

      // Delete DB record first (document_shares cascades; audit_logs stays intact)
      const delRes = await client.query('DELETE FROM documents WHERE id = $1', [
        authz.document.id,
      ]);
      if (delRes.rowCount !== 1) {
        throw new AppError(404, 'Document not found', 'DOCUMENT_NOT_FOUND');
      }

      await recordAuditEvent({
        actorUserId: user.id,
        action: 'DELETE_DOCUMENT',
        documentId: authz.document.id,
        status: 'SUCCESS',
        metadata: {
          ownerId: authz.document.owner_id,
          fileName: authz.document.original_filename,
          ip: ip || null,
        },
        client,
      });
    });
  } catch (err) {
    if (err instanceof AppError && err.statusCode === 403) {
      await recordAuditEvent({
        actorUserId: user.id,
        action: 'ACCESS_DENIED',
        documentId,
        status: 'DENIED',
        metadata: {
          ownerId: err.documentOwnerId || null,
          attemptedAction: 'DELETE',
          reason: err.message,
          ip: ip || null,
        },
      }).catch(() => {});
    }
    throw err;
  }

  if (storageKeyToDelete) {
    await deleteObject({ key: storageKeyToDelete }).catch((err) => {
      console.error('Failed to delete object from private storage:', err.message);
    });
  }
}

export async function verifyDocumentIntegrity({ documentId, user, ip }) {
  return withAuthorizedDocumentAccess(
    { documentId, user, requiredAction: 'METADATA', ip },
    async (authz, client) => {
      const buffer = await downloadObject({ key: authz.document.storage_key });
      const computedChecksum = crypto.createHash('sha256').update(buffer).digest('hex');
      const valid = computedChecksum === authz.document.sha256_checksum;

      await recordAuditEvent({
        actorUserId: user.id,
        action: 'VERIFY_INTEGRITY',
        documentId: authz.document.id,
        status: valid ? 'SUCCESS' : 'FAILED',
        metadata: {
          ownerId: authz.document.owner_id,
          fileName: authz.document.original_filename,
          valid,
          ip: ip || null,
        },
        client,
      });

      return {
        documentId: authz.document.id,
        fileName: authz.document.original_filename,
        valid,
        expectedChecksum: authz.document.sha256_checksum,
        computedChecksum,
        verifiedAt: new Date().toISOString(),
      };
    }
  );
}

export async function getDashboardData(userId) {
  const [
    ownedCountRes,
    sharedByMeCountRes,
    sharedWithMeCountRes,
    recentUploadsRes,
    recentSharingRes,
    recentActivityRes,
  ] = await Promise.all([
    query('SELECT COUNT(*)::int AS count, COALESCE(SUM(size_bytes), 0)::bigint AS total_bytes FROM documents WHERE owner_id = $1', [userId]),
    query(
      `SELECT COUNT(DISTINCT d.id)::int AS count
       FROM documents d
       INNER JOIN document_shares ds ON ds.document_id = d.id
       WHERE d.owner_id = $1
         AND ds.revoked_at IS NULL
         AND ds.permission IN ('VIEW', 'DOWNLOAD')
         AND (ds.expires_at IS NULL OR ds.expires_at > NOW())`,
      [userId]
    ),
    query(
      `SELECT COUNT(*)::int AS count
       FROM document_shares
       WHERE shared_with_user_id = $1
         AND revoked_at IS NULL
         AND permission IN ('VIEW', 'DOWNLOAD')
         AND (expires_at IS NULL OR expires_at > NOW())`,
      [userId]
    ),
    query(
      `SELECT id, original_filename, mime_type, file_extension, size_bytes, created_at
       FROM documents
       WHERE owner_id = $1
       ORDER BY created_at DESC
       LIMIT 5`,
      [userId]
    ),
    query(
      `SELECT
         ds.id,
         ds.document_id,
         d.original_filename,
         u.name AS recipient_name,
         u.email AS recipient_email,
         ds.permission,
         ds.revoked_at,
         ds.expires_at,
         ds.updated_at
       FROM document_shares ds
       INNER JOIN documents d ON d.id = ds.document_id
       INNER JOIN users u ON u.id = ds.shared_with_user_id
       WHERE d.owner_id = $1
       ORDER BY ds.updated_at DESC
       LIMIT 5`,
      [userId]
    ),
    query(
      `SELECT
         al.seq,
         al.id,
         al.action,
         al.status,
         al.document_id,
         al.created_at,
         al.metadata,
         u.name AS actor_name,
         u.email AS actor_email,
         d.original_filename AS document_name
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_user_id
       LEFT JOIN documents d ON d.id = al.document_id
       WHERE al.actor_user_id = $1 OR d.owner_id = $1
       ORDER BY al.seq DESC
       LIMIT 10`,
      [userId]
    ),
  ]);

  return {
    stats: {
      totalOwned: ownedCountRes.rows[0]?.count ?? 0,
      totalStorageBytes: Number(ownedCountRes.rows[0]?.total_bytes ?? 0),
      totalSharedByMe: sharedByMeCountRes.rows[0]?.count ?? 0,
      totalSharedWithMe: sharedWithMeCountRes.rows[0]?.count ?? 0,
    },
    recentUploads: recentUploadsRes.rows.map((r) => ({
      id: r.id,
      fileName: r.original_filename,
      mimeType: r.mime_type,
      fileExtension: r.file_extension,
      sizeBytes: Number(r.size_bytes),
      createdAt: r.created_at,
    })),
    recentSharingActivity: recentSharingRes.rows.map((r) => ({
      id: r.id,
      documentId: r.document_id,
      fileName: r.original_filename,
      recipientName: r.recipient_name,
      recipientEmail: r.recipient_email,
      permission: r.permission,
      revokedAt: r.revoked_at,
      expiresAt: r.expires_at,
      updatedAt: r.updated_at,
    })),
    recentActivity: recentActivityRes.rows.map((r) => ({
      id: r.id,
      seq: Number(r.seq),
      action: r.action,
      status: r.status,
      documentId: r.document_id,
      documentName: r.document_name || r.metadata?.fileName || null,
      actorName: r.actor_name || null,
      actorEmail: r.actor_email || r.metadata?.attemptedEmail || null,
      createdAt: r.created_at,
      metadata: r.metadata,
    })),
  };
}
