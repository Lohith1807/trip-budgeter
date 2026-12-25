import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { Errors } from '../utils/response.js';

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

function getClientIp(req) {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
  return typeof req.ip === 'string' ? req.ip : '';
}

function mapErrorMessage(errorCodes = []) {
  if (errorCodes.includes('timeout-or-duplicate')) {
    return 'Verification expired or was already used. Please verify again.';
  }
  if (errorCodes.includes('invalid-input-response')) {
    return 'Invalid verification response. Please try again.';
  }
  return 'Human verification failed. Please complete the check and try again.';
}

export function verifyTurnstile(expectedAction = 'login') {
  return async (req, res, next) => {
    const secret = env.TURNSTILE_SECRET_KEY?.trim();
    if (!secret) {
      return res.status(503).json({
        success: false,
        code: 'TURNSTILE_NOT_CONFIGURED',
        message: 'Human verification is not configured on the server.',
      });
    }

    const rawHosts =
      env.TURNSTILE_HOSTNAMES || (env.NODE_ENV !== 'production' ? 'localhost,127.0.0.1' : '');
    const allowedHosts = new Set(
      rawHosts
        .split(',')
        .map((h) => h.trim())
        .filter(Boolean)
    );
    if (allowedHosts.size === 0) {
      return res.status(503).json({
        success: false,
        code: 'TURNSTILE_NOT_CONFIGURED',
        message: 'Allowed verification hostnames are not configured.',
      });
    }

    const token = req.body?.turnstileToken ?? req.body?.['cf-turnstile-response'];
    if (typeof token !== 'string' || !token.trim() || token.length > 2048) {
      return next(Errors.badRequest('Please complete the verification check and try again.'));
    }

    const remoteip = getClientIp(req);
    const body = new URLSearchParams({
      secret,
      response: token.trim(),
      ...(remoteip ? { remoteip } : {}),
    });

    let result;
    try {
      const response = await fetch(SITEVERIFY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(10_000),
        body,
      });
      if (!response.ok) {
        throw new Error(`Siteverify HTTP ${response.status}`);
      }
      result = await response.json();
    } catch (err) {
      logger.error({ err }, 'Cloudflare Turnstile Siteverify request failed');
      return res.status(403).json({
        success: false,
        code: 'TURNSTILE_UNAVAILABLE',
        message: 'Verification service could not be reached. Please try again.',
      });
    }

    if (!result?.success) {
      const codes = Array.isArray(result?.['error-codes']) ? result['error-codes'] : [];
      logger.warn({ codes }, 'Turnstile verification rejected');
      return res.status(403).json({
        success: false,
        code: 'TURNSTILE_FAILED',
        message: mapErrorMessage(codes),
      });
    }

    if (expectedAction && result.action !== expectedAction) {
      logger.warn({ expectedAction, actualAction: result.action }, 'Turnstile action mismatch');
      return res.status(403).json({
        success: false,
        code: 'TURNSTILE_ACTION_MISMATCH',
        message: 'Verification action mismatch. Please refresh and try again.',
      });
    }

    if (!allowedHosts.has(result.hostname)) {
      logger.warn({ hostname: result.hostname }, 'Turnstile hostname mismatch');
      return res.status(403).json({
        success: false,
        code: 'TURNSTILE_HOSTNAME_MISMATCH',
        message: 'Verification domain mismatch. Please reload and try again.',
      });
    }

    return next();
  };
}
