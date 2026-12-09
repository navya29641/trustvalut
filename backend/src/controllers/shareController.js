import { z } from 'zod';
import { withTransaction } from '../config/database.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { authorizeDocumentAccess, isValidUuid } from '../services/accessService.js';
import { recordAuditEvent } from '../services/auditService.js';

const shareSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email('Valid recipient email is required')
      .transform((v) => v.toLowerCase())
      .optional(),
    userId: z.string().uuid('Invalid recipient user ID').optional(),
    permission: z.enum(['VIEW', 'DOWNLOAD', 'NO_ACCESS'], {
      errorMap: () => ({ message: 'Permission must be VIEW, DOWNLOAD, or NO_ACCESS' }),
    }),
    expiresInHours: z
      .number()
      .positive('Expiration hours must be greater than 0')
      .max(8760, 'Expiration cannot exceed 1 year')
      .nullable()
      .optional(),
  })
  .refine((data) => Boolean(data.email || data.userId), {
    message: 'Recipient email or userId is required',
  });

export async function shareDocument(req, res, next) {
  try {
    const documentId = req.params.id;
    const parsed = shareSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new AppError(400, parsed.error.issues[0]?.message || 'Invalid share request', 'VALIDATION_ERROR')
      );
    }

    const { email, userId, permission, expiresInHours = null } = parsed.data;

    let result;
    try {
      result = await withTransaction(async (client) => {
        const authz = await authorizeDocumentAccess({
          documentId,
          user: req.user,
          requiredAction: 'SHARE',
          client,
        });

        const recipientRes = email
          ? await client.query('SELECT id, name, email FROM users WHERE LOWER(email) = $1', [email])
          : await client.query('SELECT id, name, email FROM users WHERE id = $1', [userId]);

        if (recipientRes.rowCount !== 1) {
          throw new AppError(404, 'Recipient user not found', 'USER_NOT_FOUND');
        }

        const recipient = recipientRes.rows[0];

        if (recipient.id === authz.document.owner_id) {
          throw new AppError(400, 'Cannot share a document with its owner', 'SELF_SHARE_NOT_ALLOWED');
        }

        const revokedAtValue = permission === 'NO_ACCESS' ? new Date().toISOString() : null;
        const expiresAtValue =
          permission === 'NO_ACCESS' || !expiresInHours
            ? null
            : new Date(Date.now() + expiresInHours * 3600 * 1000).toISOString();

        const upsertRes = await client.query(
          `INSERT INTO document_shares
             (document_id, shared_with_user_id, shared_by_user_id, permission, revoked_at, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (document_id, shared_with_user_id)
           DO UPDATE SET
             permission = EXCLUDED.permission,
             shared_by_user_id = EXCLUDED.shared_by_user_id,
             revoked_at = EXCLUDED.revoked_at,
             expires_at = EXCLUDED.expires_at,
             updated_at = NOW()
           RETURNING id, document_id, shared_with_user_id, shared_by_user_id, permission, created_at, updated_at, revoked_at, expires_at`,
          [authz.document.id, recipient.id, req.user.id, permission, revokedAtValue, expiresAtValue]
        );

        const share = upsertRes.rows[0];
        const auditAction = permission === 'NO_ACCESS' ? 'REVOKE' : 'SHARE';

        await recordAuditEvent({
          actorUserId: req.user.id,
          action: auditAction,
          documentId: authz.document.id,
          status: 'SUCCESS',
          metadata: {
            ownerId: authz.document.owner_id,
            fileName: authz.document.original_filename,
            recipientUserId: recipient.id,
            recipientEmail: recipient.email,
            permission,
            expiresAt: share.expires_at || null,
            ip: req.ip || null,
          },
          client,
        });

        return {
          share: {
            id: share.id,
            documentId: share.document_id,
            userId: recipient.id,
            userName: recipient.name,
            userEmail: recipient.email,
            permission: share.permission,
            createdAt: share.created_at,
            updatedAt: share.updated_at,
            revokedAt: share.revoked_at,
            expiresAt: share.expires_at,
          },
        };
      });
    } catch (err) {
      if (err instanceof AppError && err.statusCode === 403 && isValidUuid(documentId)) {
        await recordAuditEvent({
          actorUserId: req.user.id,
          action: 'ACCESS_DENIED',
          documentId,
          status: 'DENIED',
          metadata: {
            ownerId: err.documentOwnerId || null,
            attemptedAction: 'SHARE',
            reason: err.message,
            ip: req.ip || null,
          },
        }).catch(() => {});
      }
      throw err;
    }

    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function listDocumentShares(req, res, next) {
  try {
    const documentId = req.params.id;
    const shares = await withTransaction(async (client) => {
      await authorizeDocumentAccess({
        documentId,
        user: req.user,
        requiredAction: 'VIEW_SHARES',
        client,
      });

      const resShares = await client.query(
        `SELECT
           ds.id,
           ds.document_id,
           ds.shared_with_user_id,
           ds.permission,
           ds.created_at,
           ds.updated_at,
           ds.revoked_at,
           ds.expires_at,
           u.name AS user_name,
           u.email AS user_email
         FROM document_shares ds
         INNER JOIN users u ON u.id = ds.shared_with_user_id
         WHERE ds.document_id = $1
         ORDER BY ds.updated_at DESC`,
        [documentId]
      );

      return resShares.rows.map((r) => {
        const isRevoked = Boolean(r.revoked_at || r.permission === 'NO_ACCESS');
        const isExpired = Boolean(!isRevoked && r.expires_at && new Date(r.expires_at).getTime() <= Date.now());
        return {
          id: r.id,
          documentId: r.document_id,
          userId: r.shared_with_user_id,
          userName: r.user_name,
          userEmail: r.user_email,
          permission: r.permission,
          status: isRevoked ? 'REVOKED' : isExpired ? 'EXPIRED' : 'ACTIVE',
          createdAt: r.created_at,
          updatedAt: r.updated_at,
          revokedAt: r.revoked_at,
          expiresAt: r.expires_at,
        };
      });
    });

    return res.status(200).json({ shares });
  } catch (err) {
    if (err instanceof AppError && err.statusCode === 403 && isValidUuid(req.params.id)) {
      await recordAuditEvent({
        actorUserId: req.user.id,
        action: 'ACCESS_DENIED',
        documentId: req.params.id,
        status: 'DENIED',
        metadata: {
          ownerId: err.documentOwnerId || null,
          attemptedAction: 'VIEW_SHARES',
          reason: err.message,
          ip: req.ip || null,
        },
      }).catch(() => {});
    }
    return next(err);
  }
}

export async function revokeShare(req, res, next) {
  try {
    const { id: documentId, userId: targetUserId } = req.params;
    if (!isValidUuid(targetUserId)) {
      return next(new AppError(400, 'Invalid user ID', 'VALIDATION_ERROR'));
    }

    let revokedShare;
    try {
      revokedShare = await withTransaction(async (client) => {
        const authz = await authorizeDocumentAccess({
          documentId,
          user: req.user,
          requiredAction: 'REVOKE',
          client,
        });

        const existingRes = await client.query(
          `SELECT ds.id, ds.permission, ds.revoked_at, u.email AS recipient_email
           FROM document_shares ds
           INNER JOIN users u ON u.id = ds.shared_with_user_id
           WHERE ds.document_id = $1 AND ds.shared_with_user_id = $2
           FOR UPDATE`,
          [authz.document.id, targetUserId]
        );

        if (existingRes.rowCount !== 1) {
          throw new AppError(404, 'Share record not found', 'SHARE_NOT_FOUND');
        }

        const existing = existingRes.rows[0];
        if (existing.revoked_at !== null && existing.permission === 'NO_ACCESS') {
          return {
            id: existing.id,
            documentId: authz.document.id,
            userId: targetUserId,
            permission: 'NO_ACCESS',
            revokedAt: existing.revoked_at,
          };
        }

        const updateRes = await client.query(
          `UPDATE document_shares
           SET permission = 'NO_ACCESS', revoked_at = NOW(), updated_at = NOW()
           WHERE id = $1
           RETURNING id, document_id, shared_with_user_id, permission, revoked_at`,
          [existing.id]
        );

        const updated = updateRes.rows[0];

        await recordAuditEvent({
          actorUserId: req.user.id,
          action: 'REVOKE',
          documentId: authz.document.id,
          status: 'SUCCESS',
          metadata: {
            ownerId: authz.document.owner_id,
            fileName: authz.document.original_filename,
            revokedUserId: targetUserId,
            recipientEmail: existing.recipient_email,
            previousPermission: existing.permission,
            ip: req.ip || null,
          },
          client,
        });

        return {
          id: updated.id,
          documentId: updated.document_id,
          userId: updated.shared_with_user_id,
          permission: updated.permission,
          revokedAt: updated.revoked_at,
        };
      });
    } catch (err) {
      if (err instanceof AppError && err.statusCode === 403 && isValidUuid(documentId)) {
        await recordAuditEvent({
          actorUserId: req.user.id,
          action: 'ACCESS_DENIED',
          documentId,
          status: 'DENIED',
          metadata: {
            ownerId: err.documentOwnerId || null,
            attemptedAction: 'REVOKE',
            targetUserId,
            reason: err.message,
            ip: req.ip || null,
          },
        }).catch(() => {});
      }
      throw err;
    }

    return res.status(200).json({
      message: 'Access revoked immediately',
      share: revokedShare,
    });
  } catch (err) {
    return next(err);
  }
}
