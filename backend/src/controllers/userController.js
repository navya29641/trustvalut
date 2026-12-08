import { z } from 'zod';
import { query } from '../config/database.js';
import { AppError } from '../middleware/errorMiddleware.js';

const searchSchema = z.object({
  q: z.string().trim().min(2, 'Search query must be at least 2 characters').max(100),
});

export async function searchUsers(req, res, next) {
  try {
    const parsed = searchSchema.safeParse({ q: req.query.q ?? req.query.email ?? '' });
    if (!parsed.success) {
      return next(
        new AppError(400, parsed.error.issues[0]?.message || 'Invalid search query', 'VALIDATION_ERROR')
      );
    }

    const pattern = `%${parsed.data.q.toLowerCase()}%`;
    const result = await query(
      `SELECT id, name, email
       FROM users
       WHERE id <> $1
         AND (LOWER(email) LIKE $2 OR LOWER(name) LIKE $2)
       ORDER BY email ASC
       LIMIT 10`,
      [req.user.id, pattern]
    );

    return res.status(200).json({ users: result.rows });
  } catch (err) {
    return next(err);
  }
}
