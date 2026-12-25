import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { Errors } from '../utils/response.js';

let sharpLoader;
async function getSharp() {
  if (sharpLoader !== undefined) return sharpLoader;
  // Cloudflare Workers runs in V8 isolates without native libvips addons; client compresses to WebP
  if (typeof WebSocketPair !== 'undefined' || navigator?.userAgent === 'Cloudflare-Workers') {
    sharpLoader = null;
    return null;
  }
  try {
    const mod = await import('sharp');
    sharpLoader = mod.default || mod;
  } catch {
    sharpLoader = null;
  }
  return sharpLoader;
}

/**
 * Compresses image uploads to WebP via sharp when running in Node.js;
 * in Cloudflare Workers, stores the browser-compressed WebP/image directly.
 */
async function prepareReceiptPayload(file) {
  if (file.mimetype?.startsWith('image/')) {
    const sharp = await getSharp();
    const base = path.basename(
      file.originalname || 'receipt',
      path.extname(file.originalname || '')
    );

    if (sharp) {
      try {
        const compressed = await sharp(file.buffer)
          .rotate()
          .resize(1400, 1400, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 78, effort: 4 })
          .toBuffer();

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

    const fallbackExt =
      file.mimetype === 'image/webp'
        ? '.webp'
        : file.mimetype === 'image/png'
          ? '.png'
          : '.jpg';
    return {
      buffer: file.buffer,
      mimeType: file.mimetype,
      sizeBytes: file.buffer.length,
      ext: fallbackExt,
      uploadName: `${base}${fallbackExt}`,
    };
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
