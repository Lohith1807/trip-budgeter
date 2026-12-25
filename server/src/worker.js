import http from 'node:http';
import { DurableObject, env as workerEnv } from 'cloudflare:workers';
import { httpServerHandler } from 'cloudflare:node';
import mongoose from 'mongoose';
import { assertValidProductionEnv, syncWorkerEnv } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';

let edgeApp = null;
let edgeHandler = null;

function buildCorsHeaders(request, activeEnv) {
  const origin = request.headers.get('Origin');
  if (!origin) return {};
  const allowed = (activeEnv.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (allowed.includes('*') || allowed.includes(origin)) {
    return {
      'Access-Control-Allow-Origin': origin,
      Vary: 'Origin',
    };
  }
  return {};
}

/**
 * Stateless Express API runner inside a SQLite-backed Durable Object pinned to `apac`
 * (near MongoDB Atlas Mumbai) so Mongoose reuses a warm persistent TCP connection pool
 * across requests instead of redoing TLS/SRV/SCRAM handshakes on every request.
 * Zero user/session state is stored in the DO; MongoDB remains the source of truth.
 */
export class MongoApiRuntime extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.app = null;
    this.nodeHandler = null;
    this.connectPromise = null;
  }

  async ensureDb(activeEnv) {
    if (mongoose.connection.readyState === 1) return;
    if (!this.connectPromise) {
      this.connectPromise = connectDB(activeEnv.MONGODB_URI, {
        isWorker: true,
        maxPoolSize: 5,
      }).finally(() => {
        this.connectPromise = null;
      });
    }
    await this.connectPromise;
  }

  async fetch(request) {
    const activeEnv = syncWorkerEnv(this.env);
    try {
      assertValidProductionEnv();

      if (!this.app) {
        this.app = createApp();
        const server = http.createServer(this.app);
        this.nodeHandler = httpServerHandler(server);
      }

      await this.ensureDb(activeEnv);
      return await this.nodeHandler.fetch(request, this.env, this.ctx);
    } catch (err) {
      if (mongoose.connection.readyState !== 1) {
        this.connectPromise = null;
      }
      return new Response(
        JSON.stringify({
          success: false,
          code: 'SERVICE_UNAVAILABLE',
          message: err?.message || 'Service temporarily unavailable. Please retry.',
        }),
        {
          status: 503,
          headers: {
            'Content-Type': 'application/json',
            ...buildCorsHeaders(request, activeEnv),
          },
        }
      );
    }
  }
}

export default {
  async fetch(request, cfEnv, ctx) {
    const activeEnv = syncWorkerEnv(cfEnv || workerEnv);

    try {
      const url = new URL(request.url);
      const needsDb =
        request.method !== 'OPTIONS' &&
        url.pathname !== '/api/v1/health' &&
        url.pathname !== '/api/v1/docs.json';

      if (!needsDb) {
        if (!edgeApp) {
          edgeApp = createApp();
          const server = http.createServer(edgeApp);
          edgeHandler = httpServerHandler(server);
        }
        return await edgeHandler.fetch(request, cfEnv, ctx);
      }

      const ns = (cfEnv || workerEnv).API_RUNTIME;
      const id = ns.idFromName('apac-pool-0');
      const stub = ns.get(id, { locationHint: 'apac' });
      return await stub.fetch(request);
    } catch (err) {
      return new Response(
        JSON.stringify({
          success: false,
          code: 'SERVICE_UNAVAILABLE',
          message: err?.message || 'Service temporarily unavailable. Please retry.',
        }),
        {
          status: 503,
          headers: {
            'Content-Type': 'application/json',
            ...buildCorsHeaders(request, activeEnv),
          },
        }
      );
    }
  },
};
