import { z } from 'zod';
import { query, withTransaction } from '../config/database.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { recordAuditEvent } from './auditService.js';

const uuidSchema = z.string().uuid();

export function isValidUuid(value) {
  return uuidSchema.safeParse(value).success;
}

/**
 * Centralized, non-cached server-side access enforcement for every document request.
 *
 * Checks on EVERY call:
 * 1. Authenticated user exists
 * 2. Document exists in PostgreSQL
 * 3. Whether user is document owner
 * 4. If not owner, whether an active (non-revoked) share record exists
 * 5. Whether current permission allows the requested action
 *
 * Uses row-level FOR SHARE locking when run inside a transaction so concurrent
 * revocations and view/download requests serialize cleanly.
 */
export async function authorizeDocumentAccess({
  documentId,
  user,
  requiredAction,
  client = null,
  lockShare = false,
}) {
  if (!user?.id) {
    throw new AppError(401, 'Authentication required', 'UNAUTHENTICATED');
  }

  if (!isValidUuid(documentId)) {
    throw new AppError(404, 'Document not found', 'DOCUMENT_NOT_FOUND');
  }

  const db = client || { query };

  const docRes = await db.query(
    `SELECT id, owner_id, original_filename, storage_key, mime_type, file_extension, size_bytes, sha256_checksum, created_at, updated_at
     FROM documents
     WHERE id = $1`,
    [documentId]
  );

  if (docRes.rowCount !== 1) {
    throw new AppError(404, 'Document not found', 'DOCUMENT_NOT_FOUND');
  }

  const document = docRes.rows[0];

  // Owner always has full authority over their own document
  if (document.owner_id === user.id) {
    return {
      allowed: true,
      accessRole: 'OWNER',
      effectivePermission: 'OWNER',
      document,
      share: null,
    };
  }

  // Authorised admin rules for share/revoke management
  if (
    user.role === 'ADMIN' &&
    (requiredAction === 'SHARE' || requiredAction === 'REVOKE' || requiredAction === 'VIEW_SHARES')
  ) {
    return {
      allowed: true,
      accessRole: 'ADMIN',
      effectivePermission: 'ADMIN',
      document,
      share: null,
    };
  }

  // Non-owners cannot share, revoke, list shares, or delete someone else's document
  if (
    requiredAction === 'SHARE' ||
    requiredAction === 'REVOKE' ||
    requiredAction === 'VIEW_SHARES' ||
    requiredAction === 'DELETE'
  ) {
    const err = new AppError(403, 'Only the document owner can perform this action', 'FORBIDDEN');
    err.documentOwnerId = document.owner_id;
    throw err;
  }

  const shareQuery = lockShare && client
    ? `SELECT id, permission, created_at, updated_at, revoked_at, expires_at
       FROM document_shares
       WHERE document_id = $1 AND shared_with_user_id = $2
       FOR SHARE`
    : `SELECT id, permission, created_at, updated_at, revoked_at, expires_at
       FROM document_shares
       WHERE document_id = $1 AND shared_with_user_id = $2`;

  const shareRes = await db.query(shareQuery, [documentId, user.id]);
  const share = shareRes.rows[0] || null;

  const isExpired = Boolean(share?.expires_at && new Date(share.expires_at).getTime() <= Date.now());

  if (!share || share.revoked_at !== null || share.permission === 'NO_ACCESS' || isExpired) {
    const err = new AppError(
      403,
      isExpired
        ? 'Access denied: your shared access to this document has expired'
        : 'Access denied: you do not have permission to access this document',
      'ACCESS_DENIED'
    );
    err.documentOwnerId = document.owner_id;
    throw err;
  }

  if (requiredAction === 'DOWNLOAD' && share.permission !== 'DOWNLOAD') {
    const err = new AppError(
      403,
      'Download forbidden: you only have view permission for this document',
      'DOWNLOAD_FORBIDDEN'
    );
    err.documentOwnerId = document.owner_id;
    throw err;
  }

  if (
    (requiredAction === 'VIEW' || requiredAction === 'METADATA') &&
    share.permission !== 'VIEW' &&
    share.permission !== 'DOWNLOAD'
  ) {
    const err = new AppError(403, 'Access denied', 'ACCESS_DENIED');
    err.documentOwnerId = document.owner_id;
    throw err;
  }

  return {
    allowed: true,
    accessRole: 'RECIPIENT',
    effectivePermission: share.permission,
    document,
    share,
  };
}

/**
 * Runs authorization + callback atomically in a transaction with FOR SHARE locking
 * on any active share row so concurrent revocation cannot race with file access.
 */
export async function withAuthorizedDocumentAccess({ documentId, user, requiredAction, ip }, handler) {
  try {
    return await withTransaction(async (client) => {
      const authz = await authorizeDocumentAccess({
        documentId,
        user,
        requiredAction,
        client,
        lockShare: true,
      });
      return handler(authz, client);
    });
  } catch (err) {
    if (err instanceof AppError && err.statusCode === 403 && isValidUuid(documentId)) {
      await recordAuditEvent({
        actorUserId: user?.id || null,
        action: 'ACCESS_DENIED',
        documentId,
        status: 'DENIED',
        metadata: {
          ownerId: err.documentOwnerId || null,
          attemptedAction: requiredAction,
          reason: err.message,
          ip: ip || null,
        },
      }).catch(() => {});
    }
    throw err;
  }
}
