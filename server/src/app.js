import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoSanitize from 'express-mongo-sanitize';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';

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

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  const allowedOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim());
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: false, // Stateless Bearer token API — no cookies/sessions
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(mongoSanitize());

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  // Local uploaded receipts (when STORAGE_PROVIDER=local)
  app.use('/uploads', express.static(path.resolve(env.UPLOAD_DIR)));

  // Swagger / OpenAPI Documentation
  app.get('/api/v1/docs.json', (_req, res) => res.json(openApiSpec));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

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

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
