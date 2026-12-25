import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const IS_WORKER =
  typeof WebSocketPair !== 'undefined' ||
  (typeof navigator !== 'undefined' && navigator?.userAgent === 'Cloudflare-Workers');

const noopLimiter = (_req, _res, next) => next();

let cachedApiLimiter = null;
let cachedAuthLimiter = null;

export function apiLimiter(req, res, next) {
  if (IS_WORKER || env.NODE_ENV === 'test') return noopLimiter(req, res, next);
  if (!cachedApiLimiter) {
    cachedApiLimiter = rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please slow down and try again shortly.',
      },
    });
  }
  return cachedApiLimiter(req, res, next);
}

export function authLimiter(req, res, next) {
  if (IS_WORKER || env.NODE_ENV === 'test') return noopLimiter(req, res, next);
  if (!cachedAuthLimiter) {
    cachedAuthLimiter = rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.AUTH_RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts. Please wait a few minutes.',
      },
    });
  }
  return cachedAuthLimiter(req, res, next);
}
