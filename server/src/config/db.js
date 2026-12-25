import dns from 'node:dns';
import mongoose from 'mongoose';
import { logger } from './logger.js';

let transactionsSupported = null;

export async function connectDB(uri, { isWorker = false } = {}) {
  mongoose.set('strictQuery', true);
  const options = isWorker
    ? { maxPoolSize: 1, minPoolSize: 0, serverSelectionTimeoutMS: 5000 }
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
  transactionsSupported = null;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  transactionsSupported = null;
}

async function detectTransactionSupport() {
  if (transactionsSupported !== null) return transactionsSupported;
  try {
    const admin = mongoose.connection.db.admin();
    const info = await admin.command({ hello: 1 });
    transactionsSupported = Boolean(info.setName || info.msg === 'isdbgrid');
  } catch {
    transactionsSupported = false;
  }
  return transactionsSupported;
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
