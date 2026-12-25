import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { logger } from '../src/config/logger.js';
import { seedDemoData } from './seedDemoData.js';

async function run() {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await connectDB(replSet.getUri());
  await seedDemoData();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`TripSplit Demo API running at http://localhost:${env.PORT}/api/v1`);
    logger.info(`Swagger docs: http://localhost:${env.PORT}/api/docs`);
  });

  const stop = async () => {
    server.close(async () => {
      await disconnectDB();
      await replSet.stop();
      process.exit(0);
    });
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

run().catch((err) => {
  logger.fatal({ err }, 'Demo server failed');
  process.exit(1);
});
