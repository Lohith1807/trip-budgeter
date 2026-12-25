import crypto from 'crypto';
import mongoose from 'mongoose';
import { Errors } from '../utils/response.js';

const idempotencySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, maxlength: 128 },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    scope: { type: String, required: true, trim: true },
    requestHash: { type: String, required: true },
    statusCode: { type: Number, required: true },
    responseBody: { type: mongoose.Schema.Types.Mixed, required: true },
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 }, // 24h TTL
  },
  { collection: 'idempotencyRecords' }
);

idempotencySchema.index({ key: 1, userId: 1, scope: 1 }, { unique: true });

export const IdempotencyRecord =
  mongoose.models.IdempotencyRecord || mongoose.model('IdempotencyRecord', idempotencySchema);

export function hashRequestPayload(body) {
  return crypto.createHash('sha256').update(JSON.stringify(body || {})).digest('hex');
}

/**
 * Checks MongoDB for a previously completed operation using the same
 * (Idempotency-Key, userId, scope). Completely stateless across instances.
 */
export function checkIdempotency(scope) {
  return async (req, res, next) => {
    try {
      const key = req.headers['idempotency-key'];
      if (!key) return next();
      if (typeof key !== 'string' || key.trim().length < 8 || key.trim().length > 128) {
        return next(Errors.badRequest('Idempotency-Key header must be 8–128 characters'));
      }
      const trimmedKey = key.trim();
      const requestHash = hashRequestPayload(req.body);

      const existing = await IdempotencyRecord.findOne({
        key: trimmedKey,
        userId: req.user.id,
        scope,
      }).lean();

      if (existing) {
        if (existing.requestHash !== requestHash) {
          return next(Errors.conflict('Idempotency-Key already used with a different request payload'));
        }
        res.setHeader('X-Idempotent-Replay', 'true');
        return res.status(existing.statusCode).json(existing.responseBody);
      }

      req.idempotency = { key: trimmedKey, scope, requestHash };
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export async function saveIdempotency(req, statusCode, responseBody, session = null) {
  if (!req.idempotency) return;
  try {
    await IdempotencyRecord.create(
      [
        {
          key: req.idempotency.key,
          userId: req.user.id,
          scope: req.idempotency.scope,
          requestHash: req.idempotency.requestHash,
          statusCode,
          responseBody,
        },
      ],
      session ? { session } : {}
    );
  } catch (err) {
    // Duplicate race on same key: ignore here; caller handles conflict cleanly
    if (err.code !== 11000) throw err;
  }
}
