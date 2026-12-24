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

  app.get('/', (_req, res) => {
    res.status(200).type('html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Q2 — Cryptographic Replay &amp; Hash-Chain API Server</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0b1120; color: #e2e8f0; padding: 24px; }
    .wrap { max-width: 900px; margin: 0 auto; }
    .card { background: #111827; border: 1px solid #243247; border-radius: 10px; padding: 18px; margin-bottom: 16px; }
    h1 { margin: 0 0 6px; font-size: 1.25rem; }
    h2 { margin: 0 0 10px; font-size: 0.92rem; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.04em; }
    p, li { color: #cbd5e1; font-size: 0.9rem; line-height: 1.5; }
    code { font-family: ui-monospace, Menlo, Consolas, monospace; background: #172033; padding: 2px 6px; border-radius: 4px; color: #38bdf8; }
    pre { background: #0a0f1d; border: 1px solid #243247; border-radius: 8px; padding: 12px; overflow: auto; font-size: 0.82rem; color: #a5f3fc; }
    .pill { display: inline-block; padding: 4px 10px; border-radius: 999px; background: rgba(34,197,94,.14); color: #4ade80; border: 1px solid rgba(34,197,94,.4); font-size: 0.78rem; font-weight: 700; }
    a { color: #38bdf8; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <span class="pill">ONLINE</span>
      <h1>Q2 — Cryptographic Replay Testing, Stateful Nonces &amp; Hash-Chain API</h1>
      <p>Express Mock API server running at <code>http://${config.host}:${config.port}</code>. This service is tested via automated Axios API requests rather than Playwright browser tests.</p>
    </div>
    <div class="card">
      <h2>Available Endpoints</h2>
      <ul>
        <li><code>GET <a href="/health">/health</a></code> — Server status &amp; replay protection audit counters</li>
        <li><code>POST /api/transactions</code> — Create transaction &amp; issue dynamic <code>X-Transaction-Id</code>, <code>X-Challenge-Token</code>, <code>X-Challenge-Timestamp</code>, <code>X-Salt-Sequence</code>, and genesis SHA-512 <code>X-Chain-Hash</code></li>
        <li><code>GET /api/transactions/:id</code> — Inspect transaction state and SHA-512 <code>chainLog</code></li>
        <li><code>PUT /api/transactions/:id</code> — Authenticated update enforcing timestamp freshness, HMAC-SHA512 signature, replay protection (<code>409</code>), and hash-chain progression</li>
      </ul>
    </div>
    <div class="card">
      <h2>Live Audit Counters</h2>
      <pre id="stats">Loading /health...</pre>
    </div>
    <div class="card">
      <h2>Run Tests &amp; View HTML Report</h2>
      <pre>cd Q2-API-Replay-Testing
npm test
npm run test:report</pre>
      <p>Generated reports are saved at <code>tests/reports/index.html</code>, <code>tests/reports/results.json</code>, and <code>EXECUTION-REPORT.md</code>.</p>
    </div>
  </div>
  <script>
    fetch('/health').then(r => r.json()).then(d => {
      document.getElementById('stats').textContent = JSON.stringify(d, null, 2);
    }).catch(e => {
      document.getElementById('stats').textContent = e.message;
    });
  </script>
</body>
</html>`);
  });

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
