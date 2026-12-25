import dotenv from 'dotenv';
import { z } from 'zod';

// No-op harmlessly in Cloudflare Workers where there is no local .env file
try {
  dotenv.config();
} catch {
  // ignore in non-filesystem runtimes
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/tripsplit'),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters')
    .default('dev-only-change-me-tripsplit-secret-key-min-32-chars'),
  JWT_ISSUER: z.string().min(1).default('tripsplit-api'),
  JWT_AUDIENCE: z.string().min(1).default('tripsplit-client'),
  JWT_EXPIRES_IN: z.string().min(1).default('2h'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  STORAGE_PROVIDER: z.enum(['mongodb', 'local', 'cloudinary', 's3']).default('mongodb'),
  UPLOAD_DIR: z.string().default('uploads'),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  TURNSTILE_SECRET_KEY: z.string().optional().default(''),
  TURNSTILE_HOSTNAMES: z.string().optional().default(''),
});

const rawProcessEnv = typeof process !== 'undefined' && process.env ? process.env : {};
const initialParsed = envSchema.safeParse(rawProcessEnv);

if (!initialParsed.success) {
  console.error('Invalid environment configuration:', initialParsed.error.flatten().fieldErrors);
}

export const env = {
  ...(initialParsed.success ? initialParsed.data : envSchema.parse({})),
};

/**
 * Syncs Cloudflare Worker bindings/secrets (or runtime env overrides) into `env`
 * so modules reading `env.X` always see live runtime secrets.
 */
export function syncWorkerEnv(bindings) {
  if (!bindings || typeof bindings !== 'object') return env;
  const merged = { ...rawProcessEnv };
  for (const [k, v] of Object.entries(bindings)) {
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      merged[k] = String(v);
    }
  }
  const parsed = envSchema.safeParse(merged);
  if (parsed.success) {
    Object.assign(env, parsed.data);
  }
  return env;
}

export function assertValidProductionEnv() {
  if (env.NODE_ENV === 'production' && env.JWT_SECRET.startsWith('dev-only-')) {
    throw new Error('FATAL: JWT_SECRET must be explicitly set in production.');
  }
}
