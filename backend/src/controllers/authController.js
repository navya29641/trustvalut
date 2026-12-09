import {
  SESSION_COOKIE_NAME,
  getCookieOptions,
} from '../middleware/authMiddleware.js';
import {
  registerSchema,
  loginSchema,
  registerUser,
  authenticateUser,
  logoutUser,
  listActiveSessions,
  revokeSessionById,
  revokeOtherSessions,
} from '../services/authService.js';
import { AppError } from '../middleware/errorMiddleware.js';

export async function register(req, res, next) {
  try {
    let payload = req.validatedBody;
    if (!payload) {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return next(
          new AppError(400, parsed.error.issues[0]?.message || 'Invalid registration input', 'VALIDATION_ERROR')
        );
      }
      payload = parsed.data;
    }

    const result = await registerUser({
      ...payload,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      existingRawToken: req.cookies?.[SESSION_COOKIE_NAME],
    });

    res.cookie(SESSION_COOKIE_NAME, result.rawToken, getCookieOptions());
    return res.status(201).json({
      user: result.user,
      csrfToken: result.csrfToken,
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    let payload = req.validatedBody;
    if (!payload) {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return next(new AppError(400, 'Invalid email or password format', 'VALIDATION_ERROR'));
      }
      payload = parsed.data;
    }

    const result = await authenticateUser({
      ...payload,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      existingRawToken: req.cookies?.[SESSION_COOKIE_NAME],
    });

    res.cookie(SESSION_COOKIE_NAME, result.rawToken, getCookieOptions());
    return res.status(200).json({
      user: result.user,
      csrfToken: result.csrfToken,
    });
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res, next) {
  try {
    await logoutUser({
      sessionId: req.session.id,
      userId: req.user.id,
      ip: req.ip,
    });

    const cookieOpts = getCookieOptions();
    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: cookieOpts.httpOnly,
      secure: cookieOpts.secure,
      sameSite: cookieOpts.sameSite,
      path: cookieOpts.path,
    });

    return res.status(200).json({ message: 'Logged out successfully' });
  } catch (err) {
    return next(err);
  }
}

export async function me(req, res) {
  return res.status(200).json({
    user: req.user,
    csrfToken: req.session.csrfToken,
  });
}

export async function getSessions(req, res, next) {
  try {
    const sessions = await listActiveSessions(req.user.id, req.session.id);
    return res.status(200).json({ sessions });
  } catch (err) {
    return next(err);
  }
}

export async function revokeSession(req, res, next) {
  try {
    const result = await revokeSessionById({
      userId: req.user.id,
      sessionId: req.params.sessionId,
      currentSessionId: req.session.id,
      ip: req.ip,
    });
    return res.status(200).json({ message: 'Session revoked', ...result });
  } catch (err) {
    return next(err);
  }
}

export async function revokeAllOtherSessions(req, res, next) {
  try {
    const result = await revokeOtherSessions({
      userId: req.user.id,
      currentSessionId: req.session.id,
      ip: req.ip,
    });
    return res.status(200).json({ message: 'Other sessions signed out', ...result });
  } catch (err) {
    return next(err);
  }
}
