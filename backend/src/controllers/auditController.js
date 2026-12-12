import { z } from 'zod';
import { query } from '../config/database.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { computeAuditHash, verifyAuditChain } from '../services/auditService.js';

const auditFilterSchema = z.object({
  action: z.string().trim().max(40).optional(),
  documentId: z.string().uuid('Invalid documentId filter').optional(),
  status: z.enum(['SUCCESS', 'DENIED', 'FAILED']).optional(),
  from: z.string().datetime({ offset: true }).optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
  to: z.string().datetime({ offset: true }).optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export async function listAuditLogs(req, res, next) {
  try {
    const rawQuery = {
      action: req.query.action || undefined,
      documentId: req.query.documentId || undefined,
      status: req.query.status || undefined,
      from: req.query.from || undefined,
      to: req.query.to || undefined,
      limit: req.query.limit || undefined,
    };

    const parsed = auditFilterSchema.safeParse(rawQuery);
    if (!parsed.success) {
      return next(
        new AppError(400, parsed.error.issues[0]?.message || 'Invalid audit filter parameters', 'VALIDATION_ERROR')
      );
    }

    const { action, documentId, status, from, to, limit = 100 } = parsed.data;
    const isAdmin = req.user.role === 'ADMIN';

    // Non-admins requesting audit history for a specific document MUST own that document
    if (!isAdmin && documentId) {
      const docRes = await query('SELECT owner_id FROM documents WHERE id = $1', [documentId]);
      let isOwner = docRes.rowCount === 1 && docRes.rows[0].owner_id === req.user.id;
      if (!isOwner && docRes.rowCount === 0) {
        const histRes = await query(
          `SELECT 1 FROM audit_logs WHERE document_id = $1 AND metadata->>'ownerId' = $2 LIMIT 1`,
          [documentId, req.user.id]
        );
        isOwner = histRes.rowCount > 0;
      }
      if (!isOwner) {
        return next(
          new AppError(403, 'You can only read audit logs for documents you own', 'FORBIDDEN')
        );
      }
    }

    const params = [];
    const conditions = [];

    if (!isAdmin) {
      params.push(req.user.id);
      const userParam = `$${params.length}`;
      // Owners see all logs for documents they own (or owned prior to deletion),
      // plus their own non-document auth events.
      conditions.push(
        `(d.owner_id = ${userParam} OR (d.id IS NULL AND al.metadata->>'ownerId' = ${userParam}::text) OR (al.document_id IS NULL AND al.actor_user_id = ${userParam}))`
      );
    }

    if (action) {
      params.push(action.toUpperCase());
      conditions.push(`al.action = $${params.length}`);
    }

    if (documentId) {
      params.push(documentId);
      conditions.push(`al.document_id = $${params.length}`);
    }

    if (status) {
      params.push(status);
      conditions.push(`al.status = $${params.length}`);
    }

    if (from) {
      params.push(new Date(from).toISOString());
      conditions.push(`al.created_at >= $${params.length}`);
    }

    if (to) {
      const toDate = /^\d{4}-\d{2}-\d{2}$/.test(to)
        ? new Date(`${to}T23:59:59.999Z`).toISOString()
        : new Date(to).toISOString();
      params.push(toDate);
      conditions.push(`al.created_at <= $${params.length}`);
    }

    params.push(limit);
    const limitParam = `$${params.length}`;

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT
        al.seq,
        al.id,
        al.actor_user_id,
        al.action,
        al.document_id,
        al.status,
        al.created_at,
        al.metadata,
        al.previous_hash,
        al.current_hash,
        u.name AS actor_name,
        u.email AS actor_email,
        d.original_filename AS document_name
      FROM audit_logs al
      LEFT JOIN users u ON u.id = al.actor_user_id
      LEFT JOIN documents d ON d.id = al.document_id
      ${whereClause}
      ORDER BY al.seq DESC
      LIMIT ${limitParam}
    `;

    const result = await query(sql, params);

    const logs = result.rows.map((row) => {
      const expectedHash = computeAuditHash({
        id: row.id,
        actorUserId: row.actor_user_id,
        action: row.action,
        documentId: row.document_id,
        status: row.status,
        createdAt: row.created_at,
        metadata: row.metadata,
        previousHash: row.previous_hash,
      });

      return {
        seq: Number(row.seq),
        id: row.id,
        actorUserId: row.actor_user_id,
        actorName: row.actor_name || null,
        actorEmail: row.actor_email || row.metadata?.attemptedEmail || null,
        action: row.action,
        documentId: row.document_id,
        documentName: row.document_name || row.metadata?.fileName || null,
        status: row.status,
        createdAt: row.created_at,
        metadata: row.metadata,
        previousHash: row.previous_hash,
        currentHash: row.current_hash,
        hashValid: expectedHash === row.current_hash,
      };
    });

    return res.status(200).json({ logs });
  } catch (err) {
    return next(err);
  }
}

export async function verifyAudit(req, res, next) {
  try {
    const verification = await verifyAuditChain();
    return res.status(200).json({ verification });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminOverview(req, res, next) {
  try {
    if (req.user.role !== 'ADMIN') {
      return next(new AppError(403, 'Administrator access required', 'FORBIDDEN'));
    }

    const [usersRes, docsRes, sharesRes, auditRes, deniedCountRes, deniedEventsRes, verification] =
      await Promise.all([
        query('SELECT COUNT(*)::int AS count FROM users'),
        query('SELECT COUNT(*)::int AS count, COALESCE(SUM(size_bytes), 0)::bigint AS total_bytes FROM documents'),
        query(
          `SELECT COUNT(*)::int AS count
           FROM document_shares
           WHERE revoked_at IS NULL
             AND permission IN ('VIEW', 'DOWNLOAD')
             AND (expires_at IS NULL OR expires_at > NOW())`
        ),
        query('SELECT COUNT(*)::int AS count FROM audit_logs'),
        query(`SELECT COUNT(*)::int AS count FROM audit_logs WHERE status IN ('DENIED', 'FAILED')`),
        query(
          `SELECT al.id, al.action, al.status, al.document_id, al.created_at, al.metadata,
                  u.email AS actor_email, d.original_filename AS document_name
           FROM audit_logs al
           LEFT JOIN users u ON u.id = al.actor_user_id
           LEFT JOIN documents d ON d.id = al.document_id
           WHERE al.status IN ('DENIED', 'FAILED')
           ORDER BY al.seq DESC
           LIMIT 8`
        ),
        verifyAuditChain(),
      ]);

    return res.status(200).json({
      stats: {
        totalUsers: usersRes.rows[0]?.count ?? 0,
        totalDocuments: docsRes.rows[0]?.count ?? 0,
        totalStorageBytes: Number(docsRes.rows[0]?.total_bytes ?? 0),
        totalActiveShares: sharesRes.rows[0]?.count ?? 0,
        totalAuditEntries: auditRes.rows[0]?.count ?? 0,
        deniedEventsCount: deniedCountRes.rows[0]?.count ?? 0,
      },
      recentDeniedEvents: deniedEventsRes.rows.map((r) => ({
        id: r.id,
        action: r.action,
        status: r.status,
        documentId: r.document_id,
        documentName: r.document_name || r.metadata?.fileName || null,
        actorEmail: r.actor_email || r.metadata?.attemptedEmail || null,
        reason: r.metadata?.reason || null,
        createdAt: r.created_at,
      })),
      verification,
    });
  } catch (err) {
    return next(err);
  }
}
