/**
 * HTTP + WebSocket server for Q1 Dynamic HTML5 Canvas Automation.
 * Serves the static frontend, exposes REST control/telemetry endpoints,
 * broadcasts live state updates over WebSocket with configurable latency/jitter,
 * and processes client pointer events (hover, click, drag).
 */

import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import { SERVER_CONFIG } from './config.js';
import { CanvasSimulation } from './simulation.js';
import { NetworkEmulator } from './networkEmulator.js';
import { createStaticHandler } from './staticServer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '../../frontend');

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(body));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error(`Invalid JSON body: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

export function createCanvasServer(options = {}) {
  const host = options.host || SERVER_CONFIG.host;
  const port = options.port !== undefined ? options.port : SERVER_CONFIG.port;
  const simulation = new CanvasSimulation(options.initialConfig || {});
  const network = new NetworkEmulator();
  const serveStatic = createStaticHandler(FRONTEND_DIR);
  const clients = new Map(); // ws -> { id }
  let tickTimer = null;

  function rawSend(ws, rawString) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(rawString);
    }
  }

  function broadcastRaw(rawString, dispatchOptions = {}) {
    for (const [ws, clientMeta] of clients.entries()) {
      network.dispatch(
        rawString,
        simulation.config,
        (payload) => rawSend(ws, payload),
        { ...dispatchOptions, clientKey: clientMeta.id }
      );
    }
  }

  function broadcastImmediate(messageObj) {
    const raw = JSON.stringify(messageObj);
    for (const ws of clients.keys()) {
      rawSend(ws, raw);
    }
  }

  function broadcastState(snapshot, dispatchOptions = {}) {
    broadcastRaw(JSON.stringify(snapshot), dispatchOptions);
  }

  function restartTickLoop() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    const interval = Math.max(20, simulation.config.tickIntervalMs);
    tickTimer = setInterval(() => {
      if (clients.size === 0 && simulation.config.paused) return;
      const snapshot = simulation.step();
      if (clients.size > 0) {
        broadcastState(snapshot);
      }
    }, interval);
  }

  function injectFault(mode) {
    const fault = simulation.createFault(mode);
    if (!fault) {
      return { ok: false, error: `Unknown fault mode: ${mode}` };
    }

    if (fault.kind === 'raw') {
      broadcastRaw(fault.rawText, { bypassDrop: true, delayOverrideMs: 0 });
    } else if (fault.kind === 'json') {
      broadcastRaw(JSON.stringify(fault.payload), { bypassDrop: true, delayOverrideMs: 0 });
    } else if (fault.kind === 'burst') {
      for (const item of fault.messages) {
        broadcastRaw(item.raw, { bypassDrop: true, delayOverrideMs: item.delayMs });
      }
    }

    return { ok: true, mode, kind: fault.kind, seq: simulation.seq, epoch: simulation.epoch };
  }

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${host}:${port}`);
    const pathname = reqUrl.pathname;

    try {
      if (req.method === 'GET' && pathname === '/health') {
        sendJson(res, 200, {
          status: 'ok',
          clients: clients.size,
          epoch: simulation.epoch,
          seq: simulation.seq,
          serverTime: Date.now()
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/state') {
        sendJson(res, 200, {
          snapshot: simulation.buildSnapshot(),
          networkStats: network.getStats(),
          clients: clients.size
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/config') {
        sendJson(res, 200, { config: simulation.config });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/config') {
        const body = await readJsonBody(req);
        const prevInterval = simulation.config.tickIntervalMs;
        const prevDetJitter = simulation.config.deterministicJitter;
        const result = simulation.updateConfig(body);
        if (result.config.tickIntervalMs !== prevInterval) {
          restartTickLoop();
        }
        if (result.config.deterministicJitter && !prevDetJitter) {
          network.resetDeterministicIndices();
        }
        broadcastImmediate({
          type: 'config_updated',
          config: result.config,
          warnings: result.warnings,
          serverTime: Date.now()
        });
        sendJson(res, 200, { ok: true, ...result });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/reset') {
        network.clearPending();
        network.resetStats();
        const snapshot = simulation.reset({ incrementEpoch: true });
        broadcastImmediate(snapshot);
        sendJson(res, 200, { ok: true, snapshot });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/tick') {
        const snapshot = simulation.step();
        broadcastImmediate(snapshot);
        sendJson(res, 200, { ok: true, snapshot });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/fault') {
        const body = await readJsonBody(req);
        const mode = body && typeof body === 'object' ? body.mode : undefined;
        const result = injectFault(mode);
        sendJson(res, result.ok ? 200 : 400, result);
        return;
      }

      if (serveStatic(req, res)) {
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 400, { error: err.message });
    }
  });

  const wss = new WebSocketServer({ server, path: SERVER_CONFIG.wsPath });

  wss.on('connection', (ws) => {
    const clientId = `client-${randomUUID().slice(0, 8)}`;
    clients.set(ws, { id: clientId });

    const welcomeSnapshot = simulation.buildSnapshot({ flags: { welcome: true } });
    rawSend(
      ws,
      JSON.stringify({
        type: 'welcome',
        clientId,
        serverTime: Date.now(),
        config: simulation.config,
        snapshot: welcomeSnapshot
      })
    );

    ws.on('message', (data) => {
      let msg;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        rawSend(ws, JSON.stringify({ type: 'error', reason: 'Malformed JSON from client' }));
        return;
      }

      if (!msg || typeof msg.type !== 'string') {
        rawSend(ws, JSON.stringify({ type: 'error', reason: 'Missing message type' }));
        return;
      }

      switch (msg.type) {
        case 'ping': {
          rawSend(
            ws,
            JSON.stringify({
              type: 'pong',
              clientSentAt: msg.clientSentAt,
              serverTime: Date.now()
            })
          );
          break;
        }

        case 'request_snapshot': {
          rawSend(ws, JSON.stringify(simulation.buildSnapshot({ flags: { requested: true } })));
          break;
        }

        case 'pointer_hover': {
          const result = simulation.handlePointerHover(clientId, msg.x, msg.y);
          if (result.changed) {
            simulation.seq += 1;
            broadcastState(simulation.buildSnapshot({ flags: { event: 'hover' } }), {
              delayOverrideMs: Math.min(simulation.config.baseLatencyMs, 200)
            });
          }
          break;
        }

        case 'pointer_click': {
          const result = simulation.handlePointerClick(clientId, msg.x, msg.y);
          simulation.seq += 1;
          const snapshot = simulation.buildSnapshot({ flags: { event: 'click', hit: result.hit } });
          rawSend(ws, JSON.stringify({ type: 'ack', action: 'click', actionId: msg.actionId, result }));
          broadcastState(snapshot);
          break;
        }

        case 'drag_start': {
          const result = simulation.handleDragStart(clientId, msg.x, msg.y, msg.elementId || null);
          simulation.seq += 1;
          rawSend(ws, JSON.stringify({ type: 'ack', action: 'drag_start', actionId: msg.actionId, result }));
          broadcastState(simulation.buildSnapshot({ flags: { event: 'drag_start' } }));
          break;
        }

        case 'drag_move': {
          const result = simulation.handleDragMove(clientId, msg.x, msg.y, msg.elementId || null);
          if (result.moved) {
            simulation.seq += 1;
            broadcastState(simulation.buildSnapshot({ flags: { event: 'drag_move' } }));
          }
          break;
        }

        case 'drag_end': {
          const result = simulation.handleDragEnd(clientId, msg.x, msg.y, msg.elementId || null);
          simulation.seq += 1;
          rawSend(ws, JSON.stringify({ type: 'ack', action: 'drag_end', actionId: msg.actionId, result }));
          broadcastState(simulation.buildSnapshot({ flags: { event: 'drag_end' } }));
          break;
        }

        case 'set_config': {
          const prevInterval = simulation.config.tickIntervalMs;
          const result = simulation.updateConfig(msg.config || {});
          if (result.config.tickIntervalMs !== prevInterval) {
            restartTickLoop();
          }
          broadcastImmediate({
            type: 'config_updated',
            config: result.config,
            warnings: result.warnings,
            serverTime: Date.now()
          });
          break;
        }

        case 'reset_scene': {
          network.clearPending();
          network.resetStats();
          const snapshot = simulation.reset({ incrementEpoch: true });
          broadcastImmediate(snapshot);
          break;
        }

        case 'inject_fault': {
          const result = injectFault(msg.mode);
          rawSend(ws, JSON.stringify({ type: 'fault_injected', ...result }));
          break;
        }

        default: {
          rawSend(ws, JSON.stringify({ type: 'error', reason: `Unknown message type: ${msg.type}` }));
        }
      }
    });

    const cleanupClient = () => {
      simulation.releaseClientLocks(clientId);
      network.removeClient(clientId);
      clients.delete(ws);
    };

    ws.on('error', cleanupClient);
    ws.on('close', cleanupClient);
  });

  wss.on('error', (err) => {
    console.error('[Q1 Backend] WebSocket server error:', err.message);
  });

  async function start() {
    await new Promise((resolve, reject) => {
      const onError = (err) => reject(err);
      server.once('error', onError);
      server.listen(port, host, () => {
        server.removeListener('error', onError);
        resolve();
      });
    });
    restartTickLoop();
    const address = server.address();
    const actualPort = typeof address === 'object' && address ? address.port : port;
    console.log(`[Q1 Backend] Listening at http://${host}:${actualPort} (WS: ws://${host}:${actualPort}${SERVER_CONFIG.wsPath})`);
    return actualPort;
  }

  async function stop() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    network.clearPending();
    for (const ws of clients.keys()) {
      ws.terminate();
    }
    await new Promise((resolve) => wss.close(resolve));
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }

  return { server, wss, simulation, network, start, stop };
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  const instance = createCanvasServer();
  instance.start();

  const shutdown = async () => {
    console.log('\n[Q1 Backend] Shutting down...');
    await instance.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
