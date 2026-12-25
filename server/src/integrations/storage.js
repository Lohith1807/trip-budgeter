import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { Errors } from '../utils/response.js';

/**
 * Compresses image uploads (auto-orient + max 1400px + WebP quality 78)
 * so receipts stay fast and lightweight inside MongoDB / object storage.
 */
async function prepareReceiptPayload(file) {
  if (file.mimetype?.startsWith('image/')) {
    try {
      const compressed = await sharp(file.buffer)
        .rotate()
        .resize(1400, 1400, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 78, effort: 4 })
        .toBuffer();

      const base = path.basename(
        file.originalname || 'receipt',
        path.extname(file.originalname || '')
      );
      return {
        buffer: compressed,
        mimeType: 'image/webp',
        sizeBytes: compressed.length,
        ext: '.webp',
        uploadName: `${base}.webp`,
      };
    } catch {
      throw Errors.badRequest('Invalid or unreadable receipt image file');
    }
  }

  return {
    buffer: file.buffer,
    mimeType: file.mimetype || 'application/pdf',
    sizeBytes: file.buffer.length,
    ext: '.pdf',
    uploadName: file.originalname || 'receipt.pdf',
  };
}

/**
 * Storage adapter supporting MongoDB compressed buffers (default for stateless deploys),
 * local disk, and Cloudinary.
 */
export async function storeReceiptFile(file) {
  const prepared = await prepareReceiptPayload(file);
  const fileKey = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${prepared.ext}`;

  if (env.STORAGE_PROVIDER === 'mongodb') {
    return {
      provider: 'mongodb',
      storageKey: fileKey,
      url: '', // filled by caller with /api/v1/receipts/:receiptId
      mimeType: prepared.mimeType,
      sizeBytes: prepared.sizeBytes,
      originalName: file.originalname || prepared.uploadName,
      data: prepared.buffer,
    };
  }

  if (
    env.STORAGE_PROVIDER === 'cloudinary' &&
    env.CLOUDINARY_CLOUD_NAME &&
    env.CLOUDINARY_API_KEY &&
    env.CLOUDINARY_API_SECRET
  ) {
    const timestamp = Math.floor(Date.now() / 1000);
    const sigStr = `folder=tripsplit/receipts&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`;
    const signature = crypto.createHash('sha1').update(sigStr).digest('hex');

    const form = new FormData();
    form.append('file', new Blob([prepared.buffer], { type: prepared.mimeType }), prepared.uploadName);
    form.append('api_key', env.CLOUDINARY_API_KEY);
    form.append('timestamp', String(timestamp));
    form.append('folder', 'tripsplit/receipts');
    form.append('signature', signature);

    const resp = await fetch(
      `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/auto/upload`,
      { method: 'POST', body: form }
    );
    if (!resp.ok) {
      throw new Error(`Cloudinary upload failed with HTTP ${resp.status}`);
    }
    const result = await resp.json();
    return {
      provider: 'cloudinary',
      storageKey: result.public_id,
      url: result.secure_url,
      mimeType: prepared.mimeType,
      sizeBytes: prepared.sizeBytes,
      originalName: file.originalname || prepared.uploadName,
    };
  }

  const dir = path.resolve(env.UPLOAD_DIR);
  await fs.mkdir(dir, { recursive: true });
  const target = path.join(dir, fileKey);
  await fs.writeFile(target, prepared.buffer);

  return {
    provider: 'local',
    storageKey: fileKey,
    url: `/uploads/${fileKey}`,
    mimeType: prepared.mimeType,
    sizeBytes: prepared.sizeBytes,
    originalName: file.originalname || prepared.uploadName,
  };
}
