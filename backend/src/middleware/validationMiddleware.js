import { AppError } from './errorMiddleware.js';

/**
 * Validates `req.body` against a Zod schema before controller execution.
 */
export function validateBody(schema, fallbackMessage = 'Invalid request payload') {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new AppError(400, fallbackMessage || parsed.error.issues[0]?.message, 'VALIDATION_ERROR')
      );
    }
    req.validatedBody = parsed.data;
    return next();
  };
}

/**
 * Validates `req.body` using the first Zod issue message when present.
 */
export function validateBodyWithIssue(schema, fallbackMessage = 'Invalid request payload') {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new AppError(400, parsed.error.issues[0]?.message || fallbackMessage, 'VALIDATION_ERROR')
      );
    }
    req.validatedBody = parsed.data;
    return next();
  };
}

/**
 * Validates `req.query` against a Zod schema.
 */
export function validateQuery(schema, fallbackMessage = 'Invalid query parameters') {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      return next(
        new AppError(400, parsed.error.issues[0]?.message || fallbackMessage, 'VALIDATION_ERROR')
      );
    }
    req.validatedQuery = parsed.data;
    return next();
  };
}
