import http from 'node:http';
import { env as workerEnv } from 'cloudflare:workers';
import { httpServerHandler } from 'cloudflare:node';
import { assertValidProductionEnv, syncWorkerEnv } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';

let app = null;
let nodeHandler = null;

export default {
  async fetch(request, cfEnv, ctx) {
    const activeEnv = syncWorkerEnv(cfEnv || workerEnv);
    assertValidProductionEnv();

    if (!app) {
      app = createApp();
      const server = http.createServer(app);
      nodeHandler = httpServerHandler(server);
    }

    const url = new URL(request.url);
    const needsDb = url.pathname !== '/api/v1/health' && url.pathname !== '/api/v1/docs.json';

    if (needsDb) {
      await connectDB(activeEnv.MONGODB_URI, { isWorker: true });
    }

    try {
      return await nodeHandler.fetch(request, cfEnv, ctx);
    } finally {
      if (needsDb) {
        ctx.waitUntil(disconnectDB().catch(() => {}));
      }
    }
  },
};
