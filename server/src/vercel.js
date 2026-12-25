import express from 'express';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';

let dbReady = null;

function ensureDb(_req, _res, next) {
  if (!dbReady) {
    dbReady = connectDB(env.MONGODB_URI).catch((err) => {
      dbReady = null;
      throw err;
    });
  }
  dbReady.then(() => next(), next);
}

const handler = express();
handler.use(ensureDb);
handler.use(createApp());

export default handler;
