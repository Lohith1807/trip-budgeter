import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/tripsplit'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters').default(
    'dev-only-change-me-tripsplit-secret-key-min-32-chars'
  ),
  JWT_ISSUER: z.string().min(1).default('tripsplit-api'),
  JWT_AUDIENCE: z.string().min(1).default('tripsplit-client'),
  JWT_EXPIRES_IN: z.string().min(1).default('2h'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  STORAGE_PROVIDER: z.enum(['mongodb', 'local', 'cloudinary', 's3']).default('mongodb'),
  UPLOAD_DIR: z.string().default('uploads'),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (
  parsed.data.NODE_ENV === 'production' &&
  parsed.data.JWT_SECRET.startsWith('dev-only-')
) {
  console.error('FATAL: JWT_SECRET must be explicitly set in production.');
  process.exit(1);
}

export const env = parsed.data;
