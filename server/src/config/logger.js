import { env } from './env.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'token',
  'secret',
  'jwtSecret',
  'authorization',
  'cookie',
  'turnstileToken',
  'cf-turnstile-response',
]);

const LEVEL_RANK = {
  trace: 10,
  debug: 20,
  info: 30,
  warn: 40,
  error: 50,
  fatal: 60,
  silent: 100,
};

function redact(value, depth = 0) {
  if (depth > 4 || value === null || value === undefined) return value;
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SENSITIVE_KEYS.has(k) ? '[REDACTED]' : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

function emit(level, metaOrMsg, maybeMsg) {
  const activeLevel = env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL;
  if ((LEVEL_RANK[level] ?? 30) < (LEVEL_RANK[activeLevel] ?? 30)) return;

  const isObj = metaOrMsg && typeof metaOrMsg === 'object';
  const entry = {
    level,
    time: new Date().toISOString(),
    service: 'tripsplit-api',
    ...(isObj ? redact(metaOrMsg) : {}),
    msg: isObj ? maybeMsg || '' : String(metaOrMsg || ''),
  };

  const line = JSON.stringify(entry);
  if (level === 'error' || level === 'fatal') {
    console.error(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug: (a, b) => emit('debug', a, b),
  info: (a, b) => emit('info', a, b),
  warn: (a, b) => emit('warn', a, b),
  error: (a, b) => emit('error', a, b),
  fatal: (a, b) => emit('fatal', a, b),
};
