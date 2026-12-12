import { Router } from 'express';
import { listAuditLogs, verifyAudit, getAdminOverview } from '../controllers/auditController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', listAuditLogs);
router.get('/verify', verifyAudit);
router.get('/admin-overview', getAdminOverview);

export default router;
