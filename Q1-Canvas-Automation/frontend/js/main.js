/**
 * Application bootstrap wiring the HTML5 Canvas renderer, WebSocket client,
 * state reconciler, circuit breaker, DOM telemetry controls, and pointer events.
 */

import { CanvasRenderer } from './canvasRenderer.js';
import { CircuitBreaker } from './circuitBreaker.js';
import { StateManager } from './stateManager.js';
import { WsClient } from './wsClient.js';
import { waitForNextPaint, waitForPixelColor } from './frameSync.js';

const canvas = document.getElementById('scene-canvas');
const connBadge = document.getElementById('conn-badge');
const cbBadge = document.getElementById('cb-badge');
const fpsBadge = document.getElementById('fps-badge');
const stallBanner = document.getElementById('stall-banner');
const eventLogEl = document.getElementById('event-log');

const metricsEls = {
  epochSeq: document.getElementById('m-epoch-seq'),
  paintedSeq: document.getElementById('m-painted-seq'),
  rtt: document.getElementById('m-rtt'),
  age: document.getElementById('m-age'),
  stale: document.getElementById('m-stale'),
  expired: document.getElementById('m-expired'),
  malformed: document.getElementById('m-malformed'),
  cbRejected: document.getElementById('m-cb-rejected'),
  interactions: document.getElementById('m-interactions'),
  drags: document.getElementById('m-drags'),
  cbFailures: document.getElementById('cb-failures'),
  cbLastReason: document.getElementById('cb-last-reason')
};

const latencyInput = document.getElementById('latency-input');
const jitterInput = document.getElementById('jitter-input');
const maxAgeInput = document.getElementById('max-age-input');
const detJitterInput = document.getElementById('det-jitter-input');
const latencyVal = document.getElementById('latency-val');
const jitterVal = document.getElementById('jitter-val');
const maxAgeVal = document.getElementById('max-age-val');
const pauseBtn = document.getElementById('pause-btn');

let actionCounter = 0;
let lastHoverSentAt = 0;
let lastDragMoveSentAt = 0;
let isPointerDown = false;
let pointerDownPos = null;
let pointerDownElement = null;
let dragStarted = false;

function nextActionId(prefix) {
  actionCounter += 1;
  return `${prefix}-${actionCounter}`;
}

function appendLog(message, severity = 'info') {
  const item = document.createElement('li');
  item.className = severity;
  const ts = new Date().toLocaleTimeString('en-GB', { hour12: false });
  item.textContent = `[${ts}] ${message}`;
  eventLogEl.prepend(item);
  while (eventLogEl.children.length > 30) {
    eventLogEl.removeChild(eventLogEl.lastChild);
  }
}

let telemetrySeq = 0;
const telemetryHistory = [];

function emitTelemetryEvent(detail) {
  telemetrySeq += 1;
  const enriched = { ...detail, eventSeq: telemetrySeq, emittedAt: Date.now() };
  telemetryHistory.push(enriched);
  if (telemetryHistory.length > 200) {
    telemetryHistory.shift();
  }
  window.dispatchEvent(new CustomEvent('canvas-telemetry', { detail: enriched }));
}

const circuitBreaker = new CircuitBreaker({
  failureThreshold: 3,
  cooldownMs: 1500,
  halfOpenSuccessThreshold: 2,
  onStateChange: (entry, snapshot) => {
    const severity = entry.to === 'OPEN' ? 'danger' : entry.to === 'HALF_OPEN' ? 'warn' : 'success';
    appendLog(`Circuit ${entry.from} -> ${entry.to}: ${entry.reason}`, severity);
    updateUiTelemetry();
    emitTelemetryEvent({ type: 'circuit_state_change', entry, circuitBreaker: snapshot });
  }
});

const renderer = new CanvasRenderer(canvas, {
  onPaint: (paintInfo) => {
    fpsBadge.textContent = `${paintInfo.fps} FPS`;
    metricsEls.paintedSeq.textContent = String(paintInfo.seq);
    emitTelemetryEvent({ type: 'canvas_painted', ...paintInfo });
  },
  onStallChange: (isStalled) => {
    stallBanner.classList.toggle('hidden', !isStalled);
    appendLog(isStalled ? 'Repaint stall simulated' : 'Repaint stall cleared', isStalled ? 'warn' : 'success');
    emitTelemetryEvent({ type: 'repaint_stall', active: isStalled });
  }
});

const stateManager = new StateManager({
  circuitBreaker,
  onEvent: (event) => {
    appendLog(event.message, event.severity);
    updateUiTelemetry();
    emitTelemetryEvent(event);
  },
  onStateApplied: (snapshot) => {
    renderer.schedulePaint(snapshot);
    updateUiTelemetry();
    syncConfigControls(snapshot.config);
  }
});

const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
const wsClient = new WsClient({
  url: `${wsProtocol}//${window.location.host}/ws`,
  onOpen: () => {
    connBadge.textContent = 'CONNECTED';
    connBadge.className = 'pill pill-online';
    appendLog('WebSocket connected', 'success');
    emitTelemetryEvent({ type: 'ws_connected' });
  },
  onClose: () => {
    connBadge.textContent = 'DISCONNECTED';
    connBadge.className = 'pill pill-offline';
    appendLog('WebSocket disconnected', 'danger');
    emitTelemetryEvent({ type: 'ws_disconnected' });
  },
  onParseError: (err, rawPreview) => {
    stateManager.handleParseError(err, rawPreview);
  },
  onMessage: (msg) => {
    switch (msg.type) {
      case 'welcome': {
        stateManager.updateConfig(msg.config);
        if (msg.snapshot) {
          stateManager.ingestSnapshot(msg.snapshot);
        }
        syncConfigControls(msg.config);
        break;
      }

      case 'state_update': {
        stateManager.ingestSnapshot(msg);
        break;
      }

      case 'pong': {
        const rtt = Date.now() - msg.clientSentAt;
        stateManager.updateClockSync(rtt, msg.serverTime);
        updateUiTelemetry();
        break;
      }

      case 'config_updated': {
        stateManager.updateConfig(msg.config);
        syncConfigControls(msg.config);
        appendLog(
          `Config updated (latency=${msg.config.baseLatencyMs}ms, jitter=${msg.config.jitterMs}ms, paused=${msg.config.paused})`,
          'info'
        );
        emitTelemetryEvent({ type: 'config_updated', config: msg.config });
        break;
      }

      case 'ack': {
        if (msg.action === 'drag_end' && msg.result?.elementId) {
          stateManager.clearPendingDragEnd(msg.result.elementId);
        }
        emitTelemetryEvent({ ...msg, type: 'action_ack' });
        break;
      }

      case 'repaint_stall': {
        renderer.triggerRepaintStall(msg.durationMs);
        break;
      }

      case 'error': {
        appendLog(`Server error: ${msg.reason}`, 'danger');
        break;
      }

      default:
        break;
    }
  }
});

function syncConfigControls(config) {
  if (!config) return;
  if (document.activeElement !== latencyInput) {
    latencyInput.value = String(config.baseLatencyMs ?? 0);
    latencyVal.textContent = String(config.baseLatencyMs ?? 0);
  }
  if (document.activeElement !== jitterInput) {
    jitterInput.value = String(config.jitterMs ?? 0);
    jitterVal.textContent = String(config.jitterMs ?? 0);
  }
  if (document.activeElement !== maxAgeInput) {
    maxAgeInput.value = String(config.maxFrameAgeMs ?? 1500);
    maxAgeVal.textContent = String(config.maxFrameAgeMs ?? 1500);
  }
  detJitterInput.checked = Boolean(config.deterministicJitter);
  pauseBtn.textContent = config.paused ? 'Resume' : 'Pause';
}

function updateUiTelemetry() {
  const t = stateManager.getTelemetry();
  const cb = t.circuitBreaker;

  metricsEls.epochSeq.textContent = `${t.epoch} / ${t.lastAppliedSeq}`;
  metricsEls.rtt.textContent = String(t.lastRttMs);
  metricsEls.age.textContent = String(t.lastFrameAgeMs);
  metricsEls.stale.textContent = String(t.staleFramesDropped);
  metricsEls.expired.textContent = String(t.expiredFramesDropped);
  metricsEls.malformed.textContent = String(t.malformedFramesDropped);
  metricsEls.cbRejected.textContent = String(cb.rejectedWhileOpen);

  const c = t.counters || { hoverEvents: 0, clickEvents: 0, dragStarts: 0, dropsCompleted: 0 };
  metricsEls.interactions.textContent = `${c.hoverEvents} / ${c.clickEvents}`;
  metricsEls.drags.textContent = `${c.dragStarts} / ${c.dropsCompleted}`;

  cbBadge.textContent = `CB: ${cb.state}`;
  cbBadge.className = `pill pill-${cb.state.toLowerCase()}`;
  metricsEls.cbFailures.textContent = `${cb.windowFailures}/${cb.failureThreshold} fails · ${cb.tripCount} trips`;
  metricsEls.cbLastReason.textContent = cb.lastReason;
}

// Pointer event handling with dynamic coordinate mapping and race-safe drag locks.
canvas.addEventListener('pointerdown', (e) => {
  const pt = renderer.viewportToLogical(e.clientX, e.clientY);
  isPointerDown = true;
  dragStarted = false;
  pointerDownPos = pt;
  pointerDownElement = stateManager.hitTest(pt.x, pt.y);
  canvas.setPointerCapture?.(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  const pt = renderer.viewportToLogical(e.clientX, e.clientY);
  const now = performance.now();

  if (isPointerDown && pointerDownElement && pointerDownElement.draggable) {
    const movedDist = Math.hypot(pt.x - pointerDownPos.x, pt.y - pointerDownPos.y);
    if (!dragStarted && movedDist >= 5) {
      dragStarted = true;
      const offsetX = pointerDownElement.x - pointerDownPos.x;
      const offsetY = pointerDownElement.y - pointerDownPos.y;
      stateManager.beginLocalDrag(pointerDownElement.id, pointerDownElement.x, pointerDownElement.y, offsetX, offsetY);
      wsClient.send({
        type: 'drag_start',
        elementId: pointerDownElement.id,
        x: pointerDownPos.x,
        y: pointerDownPos.y,
        actionId: nextActionId('drag-start')
      });
    }

    if (dragStarted) {
      const updated = stateManager.moveLocalDrag(pt.x, pt.y);
      if (updated && now - lastDragMoveSentAt >= 20) {
        lastDragMoveSentAt = now;
        wsClient.send({
          type: 'drag_move',
          elementId: updated.elementId,
          x: pt.x,
          y: pt.y
        });
      }
      return;
    }
  }

  if (now - lastHoverSentAt >= 30) {
    lastHoverSentAt = now;
    wsClient.send({ type: 'pointer_hover', x: pt.x, y: pt.y });
  }
});

function handlePointerUp(e) {
  if (!isPointerDown) return;
  const pt = renderer.viewportToLogical(e.clientX, e.clientY);

  if (dragStarted && pointerDownElement) {
    const endResult = stateManager.endLocalDrag();
    wsClient.send({
      type: 'drag_end',
      elementId: pointerDownElement.id,
      x: pt.x,
      y: pt.y,
      actionId: nextActionId('drag-end')
    });
    appendLog(
      `Dragged ${pointerDownElement.id} to (${Math.round(endResult?.x ?? pt.x)}, ${Math.round(endResult?.y ?? pt.y)})${endResult?.droppedInZone ? ' [DROPPED IN ZONE]' : ''}`,
      endResult?.droppedInZone ? 'success' : 'info'
    );
  } else {
    wsClient.send({
      type: 'pointer_click',
      x: pt.x,
      y: pt.y,
      actionId: nextActionId('click')
    });
  }

  isPointerDown = false;
  dragStarted = false;
  pointerDownPos = null;
  pointerDownElement = null;
}

canvas.addEventListener('pointerup', handlePointerUp);
canvas.addEventListener('pointercancel', handlePointerUp);
canvas.addEventListener('pointerleave', () => {
  if (!dragStarted) {
    // Move hover coordinates outside elements to restore idle color state.
    wsClient.send({ type: 'pointer_hover', x: 5, y: 5 });
  }
});

// UI controls
latencyInput.addEventListener('input', () => {
  latencyVal.textContent = latencyInput.value;
});
jitterInput.addEventListener('input', () => {
  jitterVal.textContent = jitterInput.value;
});
maxAgeInput.addEventListener('input', () => {
  maxAgeVal.textContent = maxAgeInput.value;
});

document.getElementById('apply-net-btn').addEventListener('click', () => {
  wsClient.send({
    type: 'set_config',
    config: {
      baseLatencyMs: Number(latencyInput.value),
      jitterMs: Number(jitterInput.value),
      maxFrameAgeMs: Number(maxAgeInput.value),
      deterministicJitter: detJitterInput.checked
    }
  });
});

pauseBtn.addEventListener('click', () => {
  const nextPaused = !stateManager.config.paused;
  wsClient.send({ type: 'set_config', config: { paused: nextPaused } });
});

document.getElementById('reset-scene-btn').addEventListener('click', () => {
  circuitBreaker.reset('Scene reset');
  wsClient.send({ type: 'reset_scene' });
});

document.getElementById('cb-trip-btn').addEventListener('click', () => {
  circuitBreaker.trip('Manual trip from UI');
});

document.getElementById('cb-reset-btn').addEventListener('click', () => {
  circuitBreaker.reset('Manual reset from UI');
});

document.getElementById('clear-log-btn').addEventListener('click', () => {
  eventLogEl.innerHTML = '';
});

document.querySelectorAll('[data-fault]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.getAttribute('data-fault');
    wsClient.send({ type: 'inject_fault', mode });
  });
});

// Expose read-only inspection and rAF synchronization primitives for Playwright tests.
window.Q1CanvasApp = {
  getTelemetry: () => ({
    ...stateManager.getTelemetry(),
    paintCount: renderer.paintCount,
    lastPaintedEpoch: renderer.lastPaintedEpoch,
    lastPaintedSeq: renderer.lastPaintedSeq,
    fps: renderer.fps,
    isStalled: performance.now() < renderer.stallUntil
  }),
  getSceneSnapshot: () => (renderer.lastPaintedSnapshot ? structuredClone(renderer.lastPaintedSnapshot) : null),
  logicalToViewport: (x, y) => renderer.logicalToViewport(x, y),
  viewportToLogical: (x, y) => renderer.viewportToLogical(x, y),
  samplePixel: (x, y) => renderer.samplePixel(x, y),
  waitForNextPaint: (opts) => waitForNextPaint(renderer, opts),
  waitForPixelColor: (x, y, color, opts) => waitForPixelColor(renderer, x, y, color, opts),
  getCircuitBreaker: () => circuitBreaker.getSnapshot(),
  getEventCursor: () => telemetrySeq,
  getEventHistory: (sinceSeq = 0) => telemetryHistory.filter((item) => item.eventSeq > sinceSeq),
  configureCircuitBreaker: ({ failureThreshold, failureWindowMs, cooldownMs, halfOpenSuccessThreshold }) => {
    if (Number.isFinite(failureThreshold)) circuitBreaker.failureThreshold = failureThreshold;
    if (Number.isFinite(failureWindowMs)) circuitBreaker.failureWindowMs = failureWindowMs;
    if (Number.isFinite(cooldownMs)) circuitBreaker.cooldownMs = cooldownMs;
    if (Number.isFinite(halfOpenSuccessThreshold)) {
      circuitBreaker.halfOpenSuccessThreshold = halfOpenSuccessThreshold;
    }
    updateUiTelemetry();
  }
};

wsClient.connect();
