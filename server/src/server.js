import path from 'node:path';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { assertValidProductionEnv, env } from './config/env.js';
import { logger } from './config/logger.js';
import { openApiSpec } from './config/swagger.js';

async function start() {
  assertValidProductionEnv();
  await connectDB(env.MONGODB_URI);

  const app = createApp({
    beforeNotFound: (expressApp) => {
      expressApp.use('/uploads', express.static(path.resolve(env.UPLOAD_DIR)));
      expressApp.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
    },
  });

  const server = app.listen(env.PORT, () => {
    logger.info(`TripSplit API listening on http://localhost:${env.PORT}/api/v1`);
    logger.info(`Swagger docs available at http://localhost:${env.PORT}/api/docs`);
  });

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Shutting down gracefully');
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  logger.fatal({ err }, 'Failed to start server');
  process.exit(1);
});
