import dns from 'node:dns';
import mongoose from 'mongoose';
import { logger } from './logger.js';

export async function connectDB(uri, { isWorker = false, maxPoolSize = 5 } = {}) {
  mongoose.set('strictQuery', true);
  const options = isWorker
    ? { maxPoolSize, minPoolSize: 0, serverSelectionTimeoutMS: 5000, family: 4 }
    : {};

  try {
    await mongoose.connect(uri, options);
  } catch (err) {
    const isSrvError =
      typeof uri === 'string' &&
      uri.startsWith('mongodb+srv://') &&
      (err?.syscall === 'querySrv' ||
        err?.code === 'ECONNREFUSED' ||
        err?.code === 'EREFUSED' ||
        String(err?.message || '').includes('querySrv'));
    if (!isSrvError) throw err;

    logger.warn('Local DNS refused MongoDB SRV lookup; retrying via public DNS (8.8.8.8, 1.1.1.1)');
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    await mongoose.connect(uri, options);
  }
  if (!isWorker) {
    logger.info('MongoDB connected');
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

async function detectTransactionSupport() {
  try {
    const topoType = mongoose.connection.client?.topology?.description?.type;
    if (topoType) {
      return topoType === 'ReplicaSetWithPrimary' || topoType === 'ReplicaSetNoPrimary' || topoType === 'Sharded';
    }
    const admin = mongoose.connection.db.admin();
    const info = await admin.command({ hello: 1 });
    return Boolean(info.setName || info.msg === 'isdbgrid');
  } catch {
    return false;
  }
}

/**
 * Runs a financial write atomically inside a MongoDB multi-document transaction
 * whenever connected to a replica set / Atlas / mongos.
 * Falls back to direct execution only on standalone local mongod (with warning).
 */
export async function withTransaction(work) {
  const supported = await detectTransactionSupport();
  if (!supported) {
    logger.warn('MongoDB standalone detected: executing without multi-document transaction');
    return work(null);
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export function sessionOpts(session) {
  return session ? { session } : {};
}

export function createSessionOpts(session) {
  return session ? { session, ordered: true } : {};
}
