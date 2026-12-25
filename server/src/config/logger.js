import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.passwordHash',
      '*.currentPassword',
      '*.newPassword',
      '*.token',
      '*.secret',
      '*.jwtSecret',
    ],
    censor: '[REDACTED]',
  },
  base: { service: 'tripsplit-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
});
