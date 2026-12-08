import { Router } from 'express';
import {
  upload,
  getOwned,
  getSharedWithMe,
  getDashboard,
  getById,
  view,
  download,
  remove,
} from '../controllers/documentController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { requireCsrf } from '../middleware/csrfMiddleware.js';
import { uploadSingleDocument } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(requireAuth);

router.post('/upload', requireCsrf, uploadSingleDocument, upload);
router.get('/dashboard', getDashboard);
router.get('/owned', getOwned);
router.get('/shared-with-me', getSharedWithMe);
router.get('/:id', getById);
router.get('/:id/view', view);
router.get('/:id/download', download);
router.delete('/:id', requireCsrf, remove);

export default router;
