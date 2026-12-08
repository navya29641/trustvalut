import { Router } from 'express';
import {
  shareDocument,
  listDocumentShares,
  revokeShare,
} from '../controllers/shareController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { requireCsrf } from '../middleware/csrfMiddleware.js';

const router = Router();

router.use(requireAuth);

router.post('/:id/share', requireCsrf, shareDocument);
router.get('/:id/shares', listDocumentShares);
router.delete('/:id/shares/:userId', requireCsrf, revokeShare);

export default router;
