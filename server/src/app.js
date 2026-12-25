import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoSanitize from 'express-mongo-sanitize';

import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { openApiSpec } from './config/swagger.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

import authRoutes from './modules/auth/auth.routes.js';
import tripRoutes from './modules/trips/trip.routes.js';
import memberRoutes from './modules/members/member.routes.js';
import budgetRoutes from './modules/budgets/budget.routes.js';
import expenseRoutes from './modules/expenses/expense.routes.js';
import splitRoutes from './modules/splits/split.routes.js';
import settlementRoutes from './modules/settlements/settlement.routes.js';
import analyticsRoutes from './modules/analytics/analytics.routes.js';
import dashboardRoutes from './modules/analytics/dashboard.routes.js';

export function createApp({ beforeNotFound } = {}) {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  app.use(
    cors({
      origin: (origin, cb) => {
        const allowedOrigins = env.CORS_ORIGIN.split(',')
          .map((o) => o.trim())
          .filter(Boolean);
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: false, // Stateless Bearer token API — no cookies/sessions
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
      maxAge: 86400, // Cache CORS preflight in browsers for 24h to eliminate repeat OPTIONS round-trips
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(mongoSanitize());

  // Lightweight structured request logging (works identically in Node and Cloudflare Workers)
  app.use((req, res, next) => {
    if (env.NODE_ENV === 'test') return next();
    const start = Date.now();
    res.on('finish', () => {
      logger.info(
        {
          method: req.method,
          path: req.originalUrl,
          statusCode: res.statusCode,
          durationMs: Date.now() - start,
        },
        'request completed'
      );
    });
    return next();
  });

  // OpenAPI JSON spec (stateless)
  app.get('/api/v1/docs.json', (_req, res) => res.json(openApiSpec));

  // Health check (stateless)
  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      status: 'ok',
      architecture: 'stateless-modular-monolith',
      timestamp: new Date().toISOString(),
    });
  });

  // Rate limit & mount feature routers under /api/v1
  const v1 = express.Router();
  v1.use(apiLimiter);
  v1.use('/auth', authRoutes);
  v1.use('/', dashboardRoutes);
  v1.use('/trips', tripRoutes);
  v1.use('/', memberRoutes);
  v1.use('/', budgetRoutes);
  v1.use('/', expenseRoutes);
  v1.use('/', splitRoutes);
  v1.use('/', settlementRoutes);
  v1.use('/', analyticsRoutes);

  app.use('/api/v1', v1);

  if (typeof beforeNotFound === 'function') {
    beforeNotFound(app);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
