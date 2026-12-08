import path from 'node:path';
import multer from 'multer';
import { fileTypeFromBuffer } from 'file-type';
import { AppError } from './errorMiddleware.js';

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTENSIONS = new Map([
  ['pdf', ['application/pdf']],
  ['png', ['image/png']],
  ['jpg', ['image/jpeg']],
  ['jpeg', ['image/jpeg']],
  ['webp', ['image/webp']],
  ['txt', ['text/plain']],
  ['csv', ['text/csv', 'application/csv', 'text/plain', 'application/vnd.ms-excel']],
  ['json', ['application/json', 'text/plain']],
  ['docx', ['application/vnd.openxmlformats-officedocument.wordprocessingml.document']],
  ['xlsx', ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']],
]);

const TEXT_EXTENSIONS = new Set(['txt', 'csv', 'json']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').replace(/^\./, '').toLowerCase();
    if (!ext || !ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        new AppError(
          400,
          'Unsupported file extension. Allowed: pdf, png, jpg, jpeg, webp, txt, csv, json, docx, xlsx',
          'INVALID_FILE_TYPE'
        )
      );
    }

    const allowedMimes = ALLOWED_EXTENSIONS.get(ext);
    if (!allowedMimes.includes((file.mimetype || '').toLowerCase())) {
      return cb(
        new AppError(
          400,
          `MIME type ${file.mimetype} does not match .${ext} file extension`,
          'MIME_MISMATCH'
        )
      );
    }

    return cb(null, true);
  },
});

export const uploadSingleDocument = upload.single('file');

/**
 * Sanitizes a user-supplied filename for display only (never used for storage keys).
 */
export function sanitizeDisplayFilename(originalname) {
  const base = path.basename(String(originalname || 'document'))
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, '_')
    .trim();
  return (base || 'document').slice(0, 200);
}

/**
 * Verifies file buffer magic bytes against the declared extension/MIME type
 * to block disguised executables or HTML/script payloads.
 */
export async function validateUploadedFileContent(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new AppError(400, 'Uploaded file is empty or missing', 'EMPTY_FILE');
  }

  if (file.buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new AppError(413, 'File exceeds maximum allowed size of 10 MB', 'FILE_TOO_LARGE');
  }

  const ext = path.extname(file.originalname || '').replace(/^\./, '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new AppError(400, 'Unsupported file extension', 'INVALID_FILE_TYPE');
  }

  const detected = await fileTypeFromBuffer(file.buffer);

  if (TEXT_EXTENSIONS.has(ext)) {
    // Reject binary magic bytes or NUL bytes disguised as text/csv/json
    if (detected) {
      throw new AppError(
        400,
        `Binary content (${detected.mime}) cannot be uploaded as .${ext}`,
        'MIME_MISMATCH'
      );
    }
    if (file.buffer.includes(0)) {
      throw new AppError(400, 'Invalid binary bytes in text file', 'INVALID_FILE_CONTENT');
    }
    const text = file.buffer.toString('utf8');
    if (ext === 'json') {
      try {
        JSON.parse(text);
      } catch {
        throw new AppError(400, 'Invalid JSON file content', 'INVALID_FILE_CONTENT');
      }
    }
    const canonicalMime =
      ext === 'csv' ? 'text/csv' : ext === 'json' ? 'application/json' : 'text/plain';
    return { ext, mimeType: canonicalMime };
  }

  // Binary formats must match magic-byte detection
  if (!detected) {
    throw new AppError(
      400,
      `Could not verify file signature for .${ext} upload`,
      'INVALID_FILE_CONTENT'
    );
  }

  const expectedExt = ext === 'jpeg' ? 'jpg' : ext;
  const officeZipMatch =
    (ext === 'docx' || ext === 'xlsx') &&
    (detected.ext === ext || detected.ext === 'zip');

  if (detected.ext !== expectedExt && !officeZipMatch) {
    throw new AppError(
      400,
      `File signature (${detected.ext}) does not match declared .${ext} extension`,
      'MIME_MISMATCH'
    );
  }

  const canonicalMime = ALLOWED_EXTENSIONS.get(ext)[0];
  return { ext, mimeType: canonicalMime };
}
