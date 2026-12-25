import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { env } from '../config/env.js';

/**
 * Storage adapter supporting local disk (default for dev/self-host).
 * Cloudinary/S3 credentials can be wired via STORAGE_PROVIDER without changing callers.
 */
export async function storeReceiptFile(file) {
  const ext = path.extname(file.originalname || '').toLowerCase() || '.bin';
  const safeExt = /^\.[a-z0-9]{1,6}$/.test(ext) ? ext : '.bin';
  const fileKey = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${safeExt}`;

  if (env.STORAGE_PROVIDER === 'cloudinary' && env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) {
    // Upload via Cloudinary REST signed API without extra SDK dependency
    const timestamp = Math.floor(Date.now() / 1000);
    const sigStr = `folder=tripsplit/receipts&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`;
    const signature = crypto.createHash('sha1').update(sigStr).digest('hex');

    const form = new FormData();
    form.append('file', new Blob([file.buffer], { type: file.mimetype }), file.originalname);
    form.append('api_key', env.CLOUDINARY_API_KEY);
    form.append('timestamp', String(timestamp));
    form.append('folder', 'tripsplit/receipts');
    form.append('signature', signature);

    const resp = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/auto/upload`, {
      method: 'POST',
      body: form,
    });
    if (!resp.ok) {
      throw new Error(`Cloudinary upload failed with HTTP ${resp.status}`);
    }
    const result = await resp.json();
    return {
      provider: 'cloudinary',
      storageKey: result.public_id,
      url: result.secure_url,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      originalName: file.originalname,
    };
  }

  // Local persistent disk storage
  const dir = path.resolve(env.UPLOAD_DIR);
  await fs.mkdir(dir, { recursive: true });
  const target = path.join(dir, fileKey);
  await fs.writeFile(target, file.buffer);

  return {
    provider: 'local',
    storageKey: fileKey,
    url: `/uploads/${fileKey}`,
    mimeType: file.mimetype,
    sizeBytes: file.size,
    originalName: file.originalname,
  };
}
