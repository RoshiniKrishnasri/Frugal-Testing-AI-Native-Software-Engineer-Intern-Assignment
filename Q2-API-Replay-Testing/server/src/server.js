/**
 * Express mock API server entry point for Q2 Cryptographic Replay Testing.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { CONFIG } from './config.js';
import { ReplayProtectionStore } from './replayStore.js';
import { createTransactionRouter } from './routes/transactions.js';

const __filename = fileURLToPath(import.meta.url);

export function createReplayServer(customConfig = {}) {
  const config = { ...CONFIG, ...customConfig };
  const store = new ReplayProtectionStore();
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'q2-api-replay-server',
      stats: store.auditStats,
      serverTime: Date.now()
    });
  });

  app.use('/api/transactions', createTransactionRouter({ store, config }));

  // Handle malformed JSON bodies and unexpected errors with structured JSON responses
  app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({
        error: 'MALFORMED_JSON',
        message: err.message
      });
    }
    const status = Number.isInteger(err?.status) && err.status >= 400 ? err.status : 500;
    return res.status(status).json({
      error: 'INTERNAL_SERVER_ERROR',
      message: err?.message || 'Unexpected server error'
    });
  });

  let httpServer = null;

  async function start() {
    await new Promise((resolve, reject) => {
      const candidate = app.listen(config.port, config.host, () => {
        candidate.removeListener('error', reject);
        httpServer = candidate;
        resolve();
      });
      candidate.once('error', reject);
    });
    const addr = httpServer.address();
    const actualPort = typeof addr === 'object' && addr ? addr.port : config.port;
    const baseUrl = `http://${config.host}:${actualPort}`;
    console.log(`[Q2 Server] Listening at ${baseUrl}`);
    return { port: actualPort, baseUrl };
  }

  async function stop() {
    if (!httpServer) return;
    await new Promise((resolve) => httpServer.close(resolve));
    httpServer = null;
  }

  return { app, store, config, start, stop };
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  const instance = createReplayServer();
  instance.start();

  const shutdown = async () => {
    console.log('\n[Q2 Server] Shutting down...');
    await instance.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
