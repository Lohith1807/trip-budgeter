import http from 'node:http';
import { env as workerEnv } from 'cloudflare:workers';
import { httpServerHandler } from 'cloudflare:node';
import { assertValidProductionEnv, syncWorkerEnv } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';

let app = null;
let nodeHandler = null;
let dbLock = Promise.resolve();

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

// Serialize DB-backed invocations within an isolate so Mongoose's global connection
// and workerd request-scoped sockets never overlap or disconnect mid-query.
function runExclusiveDb(work) {
  const next = dbLock.then(work, work);
  dbLock = next.catch(() => {});
  return next;
}

export default {
  async fetch(request, cfEnv, ctx) {
    const activeEnv = syncWorkerEnv(cfEnv || workerEnv);

    try {
      assertValidProductionEnv();

      if (!app) {
        app = createApp();
        const server = http.createServer(app);
        nodeHandler = httpServerHandler(server);
      }

      const url = new URL(request.url);
      const needsDb =
        request.method !== 'OPTIONS' &&
        url.pathname !== '/api/v1/health' &&
        url.pathname !== '/api/v1/docs.json';

      if (!needsDb) {
        return await nodeHandler.fetch(request, cfEnv, ctx);
      }

      return await runExclusiveDb(async () => {
        await connectDB(activeEnv.MONGODB_URI, { isWorker: true });
        try {
          return await nodeHandler.fetch(request, cfEnv, ctx);
        } finally {
          await disconnectDB().catch(() => {});
        }
      });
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
