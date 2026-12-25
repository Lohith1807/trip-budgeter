import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { logger } from '../src/config/logger.js';
import { User } from '../src/modules/users/user.model.js';
import { seedDemoData } from './seedDemoData.js';

async function main() {
  await connectDB(env.MONGODB_URI);
  try {
    const existingUsers = await User.countDocuments();
    if (existingUsers > 0) {
      logger.info({ existingUsers }, 'Database already contains users; skipping seed');
      return;
    }
    await seedDemoData();
  } finally {
    await disconnectDB();
  }
}

main().catch((err) => {
  logger.fatal({ err }, 'Seed script failed');
  process.exit(1);
});
