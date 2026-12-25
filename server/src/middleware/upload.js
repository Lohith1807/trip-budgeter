import multer from 'multer';
import { env } from '../config/env.js';
import { Errors } from '../utils/response.js';

const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const storage = multer.memoryStorage();

export const receiptUpload = multer({
  storage,
  limits: {
    fileSize: env.MAX_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      return cb(Errors.badRequest('Only JPG, PNG, WebP images and PDF receipts are allowed'));
    }
    return cb(null, true);
  },
});
