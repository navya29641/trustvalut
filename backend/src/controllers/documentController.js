import {
  uploadDocument,
  listOwnedDocuments,
  listSharedWithMeDocuments,
  getDocumentDetails,
  accessDocumentContent,
  deleteDocument,
  verifyDocumentIntegrity,
  getDashboardData,
} from '../services/documentService.js';
import { AppError } from '../middleware/errorMiddleware.js';

function sanitizeHeaderFilename(name) {
  return String(name || 'document').replace(/["\\\r\n]/g, '_');
}

export async function upload(req, res, next) {
  try {
    if (!req.file) {
      return next(new AppError(400, 'No file uploaded', 'MISSING_FILE'));
    }

    const doc = await uploadDocument({
      ownerId: req.user.id,
      file: req.file,
      ip: req.ip,
    });

    return res.status(201).json({ document: doc });
  } catch (err) {
    return next(err);
  }
}

export async function getOwned(req, res, next) {
  try {
    const documents = await listOwnedDocuments(req.user.id);
    return res.status(200).json({ documents });
  } catch (err) {
    return next(err);
  }
}

export async function getSharedWithMe(req, res, next) {
  try {
    const documents = await listSharedWithMeDocuments(req.user.id);
    return res.status(200).json({ documents });
  } catch (err) {
    return next(err);
  }
}

export async function getDashboard(req, res, next) {
  try {
    const data = await getDashboardData(req.user.id);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const document = await getDocumentDetails({
      documentId: req.params.id,
      user: req.user,
      ip: req.ip,
    });
    return res.status(200).json({ document });
  } catch (err) {
    return next(err);
  }
}

export async function view(req, res, next) {
  try {
    const { buffer, document } = await accessDocumentContent({
      documentId: req.params.id,
      user: req.user,
      mode: 'view',
      ip: req.ip,
    });

    const safeName = sanitizeHeaderFilename(document.original_filename);
    res.set({
      'Content-Type': document.mime_type,
      'Content-Disposition': `inline; filename="${safeName}"`,
      'Content-Length': String(buffer.length),
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      Pragma: 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.status(200).send(buffer);
  } catch (err) {
    return next(err);
  }
}

export async function download(req, res, next) {
  try {
    const { buffer, document } = await accessDocumentContent({
      documentId: req.params.id,
      user: req.user,
      mode: 'download',
      ip: req.ip,
    });

    const safeName = sanitizeHeaderFilename(document.original_filename);
    res.set({
      'Content-Type': document.mime_type,
      'Content-Disposition': `attachment; filename="${safeName}"`,
      'Content-Length': String(buffer.length),
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      Pragma: 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.status(200).send(buffer);
  } catch (err) {
    return next(err);
  }
}

export async function verifyIntegrity(req, res, next) {
  try {
    const verification = await verifyDocumentIntegrity({
      documentId: req.params.id,
      user: req.user,
      ip: req.ip,
    });
    return res.status(200).json({ verification });
  } catch (err) {
    return next(err);
  }
}

export async function remove(req, res, next) {
  try {
    await deleteDocument({
      documentId: req.params.id,
      user: req.user,
      ip: req.ip,
    });
    return res.status(200).json({ message: 'Document deleted successfully' });
  } catch (err) {
    return next(err);
  }
}
