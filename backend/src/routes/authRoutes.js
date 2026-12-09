import { Router } from 'express';
import {
  register,
  login,
  logout,
  me,
  getSessions,
  revokeSession,
  revokeAllOtherSessions,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { requireCsrf } from '../middleware/csrfMiddleware.js';
import { createAuthRateLimiter } from '../middleware/rateLimitMiddleware.js';
import { validateBody, validateBodyWithIssue } from '../middleware/validationMiddleware.js';
import { loginSchema, registerSchema } from '../services/authService.js';

const router = Router();
const authLimiter = createAuthRateLimiter();

router.post(
  '/register',
  authLimiter,
  validateBodyWithIssue(registerSchema, 'Invalid registration input'),
  register
);
router.post(
  '/login',
  authLimiter,
  validateBody(loginSchema, 'Invalid email or password format'),
  login
);
router.post('/logout', requireAuth, requireCsrf, logout);
router.get('/me', requireAuth, me);
router.get('/sessions', requireAuth, getSessions);
router.post('/sessions/revoke-others', requireAuth, requireCsrf, revokeAllOtherSessions);
router.delete('/sessions/:sessionId', requireAuth, requireCsrf, revokeSession);

export default router;
