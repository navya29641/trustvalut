import { Router } from 'express';
import { listAuditLogs, verifyAudit } from '../controllers/auditController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', listAuditLogs);
router.get('/verify', verifyAudit);

export default router;
