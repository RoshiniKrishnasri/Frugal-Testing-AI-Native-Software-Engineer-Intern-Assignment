/**
 * Event-driven and requestAnimationFrame-based Playwright synchronization helpers.
 * Uses zero fixed sleeps (no page.waitForTimeout).
 */

import { AutomationCircuitBreaker } from './circuitBreaker.js';

export function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = Number.parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

export async function waitForAppReady(page) {
  await page.goto('/');
  await page.waitForFunction(() => {
    const badge = document.querySelector('[data-testid="connection-status"]');
    return (
      Boolean(window.Q1CanvasApp) &&
      badge?.textContent === 'CONNECTED' &&
      window.Q1CanvasApp.getSceneSnapshot() !== null &&
      window.Q1CanvasApp.getTelemetry().lastPaintedSeq >= 1
    );
  });
}

export async function configureServer(request, configPatch) {
  const res = await request.post('/api/config', { data: configPatch });
  if (!res.ok()) {
    throw new Error(`POST /api/config failed with ${res.status()}`);
  }
  return res.json();
}

export async function injectFault(request, mode) {
  const res = await request.post('/api/fault', { data: { mode } });
  if (!res.ok()) {
    throw new Error(`POST /api/fault (${mode}) failed with ${res.status()}`);
  }
  return res.json();
}

export async function getServerState(request) {
  const res = await request.get('/api/state');
  if (!res.ok()) {
    throw new Error(`GET /api/state failed with ${res.status()}`);
  }
  return res.json();
}

/**
 * Resets simulation state on the backend (incrementing epoch), clears client breaker,
 * and waits for the browser's requestAnimationFrame loop to paint the new epoch.
 */
export async function resetSceneAndWait(page, request) {
  await configureServer(request, {
    baseLatencyMs: 0,
    jitterMs: 0,
    dropProbability: 0,
    reorderProbability: 0,
    deterministicJitter: false,
    paused: false,
    speedMultiplier: 1.0,
    tickIntervalMs: 50,
    maxFrameAgeMs: 1500
  });

  await page.getByTestId('cb-reset-btn').click();
  const res = await request.post('/api/reset');
  if (!res.ok()) {
    throw new Error(`POST /api/reset failed with ${res.status()}`);
  }
  const { snapshot } = await res.json();

  await page.evaluate(
    async ({ minEpoch, minSeq }) => {
      await window.Q1CanvasApp.waitForNextPaint({ minEpoch, minSeq, timeoutMs: 5000 });
    },
    { minEpoch: snapshot.epoch, minSeq: snapshot.seq }
  );

  return snapshot;
}

/**
 * Reads the current monotonic telemetry event cursor from the frontend ring buffer.
 * Capture this before triggering an action so fast WebSocket events can never be missed.
 */
export async function getEventCursor(page) {
  return page.evaluate(() => window.Q1CanvasApp.getEventCursor());
}

/**
 * Waits for a specific telemetry event dispatched after `sinceSeq`.
 * Checks the frontend event buffer first to eliminate listener-attachment races.
 */
export async function waitForTelemetryEvent(page, eventType, options = {}) {
  const { sinceSeq = 0, action = null, timeoutMs = 6000 } =
    typeof options === 'number' ? { timeoutMs: options } : options;

  return page.evaluate(
    ({ type, minSeq, expectedAction, timeout }) =>
      new Promise((resolve, reject) => {
        const matches = (detail) =>
          Boolean(detail) &&
          detail.type === type &&
          detail.eventSeq > minSeq &&
          (expectedAction === null || detail.action === expectedAction);

        const existing = window.Q1CanvasApp.getEventHistory(minSeq).find(matches);
        if (existing) {
          resolve(existing);
          return;
        }

        const timer = window.setTimeout(() => {
          window.removeEventListener('canvas-telemetry', handler);
          reject(
            new Error(
              `Timed out waiting for telemetry event "${type}"${expectedAction ? ` (action=${expectedAction})` : ''} after eventSeq=${minSeq}`
            )
          );
        }, timeout);

        function handler(event) {
          if (matches(event.detail)) {
            window.clearTimeout(timer);
            window.removeEventListener('canvas-telemetry', handler);
            resolve(event.detail);
          }
        }

        window.addEventListener('canvas-telemetry', handler);
      }),
    { type: eventType, minSeq: sinceSeq, expectedAction: action, timeout: timeoutMs }
  );
}

/**
 * Waits until the frontend circuit breaker reaches `expectedState` using event history + listeners.
 */
export async function waitForCircuitState(page, expectedState, options = {}) {
  const { sinceSeq = 0, timeoutMs = 6000 } =
    typeof options === 'number' ? { timeoutMs: options } : options;

  return page.evaluate(
    ({ target, minSeq, timeout }) =>
      new Promise((resolve, reject) => {
        const existing = window.Q1CanvasApp.getEventHistory(minSeq).find(
          (item) =>
            item.type === 'circuit_state_change' &&
            item.circuitBreaker?.state === target
        );
        if (existing) {
          resolve(existing.circuitBreaker);
          return;
        }

        if (minSeq === 0) {
          const current = window.Q1CanvasApp.getCircuitBreaker();
          if (current.state === target) {
            resolve(current);
            return;
          }
        }

        const timer = window.setTimeout(() => {
          window.removeEventListener('canvas-telemetry', handler);
          reject(
            new Error(
              `Timed out waiting for circuit breaker state "${target}" (current="${window.Q1CanvasApp.getCircuitBreaker().state}")`
            )
          );
        }, timeout);

        function handler(event) {
          if (
            event.detail?.type === 'circuit_state_change' &&
            event.detail?.eventSeq > minSeq &&
            event.detail?.circuitBreaker?.state === target
          ) {
            window.clearTimeout(timer);
            window.removeEventListener('canvas-telemetry', handler);
            resolve(event.detail.circuitBreaker);
          }
        }

        window.addEventListener('canvas-telemetry', handler);
      }),
    { target: expectedState, minSeq: sinceSeq, timeout: timeoutMs }
  );
}

/**
 * Computes live viewport coordinates for a canvas element using dynamic bounding rect scaling.
 */
export async function getElementViewportPoint(page, elementId) {
  return page.evaluate((id) => {
    const snapshot = window.Q1CanvasApp.getSceneSnapshot();
    const el = snapshot?.elements?.find((item) => item.id === id);
    if (!el) throw new Error(`Element "${id}" not found in painted scene snapshot`);
    const projected = window.Q1CanvasApp.logicalToViewport(el.x, el.y);
    return {
      elementId: el.id,
      logical: { x: el.x, y: el.y },
      viewport: { x: projected.x, y: projected.y },
      rect: projected.rect,
      state: el.state,
      color: el.color,
      seq: snapshot.seq,
      epoch: snapshot.epoch
    };
  }, elementId);
}

/**
 * Pure visual canvas scanner: finds the centroid of pixels matching `targetHex`
 * strictly inside requestAnimationFrame via getImageData (no state coordinates used).
 */
export async function findColorCentroidByRaf(page, targetHex, { tolerance = 18, step = 4, timeoutMs = 4000 } = {}) {
  const targetRgb = hexToRgb(targetHex);
  return page.evaluate(
    ({ rgb, tol, sampleStep, timeout }) =>
      new Promise((resolve, reject) => {
        const canvas = document.querySelector('#scene-canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const startedAt = performance.now();
        let framesChecked = 0;

        function scan() {
          framesChecked += 1;
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          let sumX = 0;
          let sumY = 0;
          let count = 0;

          for (let y = 26; y < canvas.height - 26; y += sampleStep) {
            for (let x = 26; x < canvas.width - 26; x += sampleStep) {
              const idx = (y * canvas.width + x) * 4;
              const dr = img[idx] - rgb.r;
              const dg = img[idx + 1] - rgb.g;
              const db = img[idx + 2] - rgb.b;
              const dist = Math.sqrt(dr * dr + dg * dg + db * db);
              if (dist <= tol) {
                sumX += x;
                sumY += y;
                count += 1;
              }
            }
          }

          if (count >= 12) {
            const logicalX = sumX / count;
            const logicalY = sumY / count;
            const rect = canvas.getBoundingClientRect();
            resolve({
              logical: { x: Math.round(logicalX * 10) / 10, y: Math.round(logicalY * 10) / 10 },
              viewport: {
                x: rect.left + (logicalX / canvas.width) * rect.width,
                y: rect.top + (logicalY / canvas.height) * rect.height
              },
              matchedSamples: count,
              framesChecked,
              rect: { width: rect.width, height: rect.height }
            });
            return;
          }

          if (performance.now() - startedAt > timeout) {
            reject(
              new Error(`Could not locate color rgb(${rgb.r},${rgb.g},${rgb.b}) centroid after ${framesChecked} rAF frames`)
            );
            return;
          }

          window.requestAnimationFrame(scan);
        }

        window.requestAnimationFrame(scan);
      }),
    { rgb: targetRgb, tol: tolerance, sampleStep: step, timeout: timeoutMs }
  );
}

/**
 * Waits inside requestAnimationFrame until a live element's painted center pixel
 * matches the expected hex color.
 */
export async function waitForElementPixelColor(
  page,
  elementId,
  expectedHex,
  { tolerance = 22, minConsecutiveFrames = 2, timeoutMs = 4000 } = {}
) {
  const targetRgb = hexToRgb(expectedHex);
  return page.evaluate(
    ({ id, rgb, tol, minFrames, timeout }) =>
      new Promise((resolve, reject) => {
        const startedAt = performance.now();
        let consecutive = 0;
        let framesChecked = 0;

        function check() {
          framesChecked += 1;
          const snapshot = window.Q1CanvasApp.getSceneSnapshot();
          const el = snapshot?.elements?.find((item) => item.id === id);
          if (!el) {
            reject(new Error(`Element "${id}" missing while sampling color`));
            return;
          }

          const sample = window.Q1CanvasApp.samplePixel(el.x, el.y);
          const dr = sample.r - rgb.r;
          const dg = sample.g - rgb.g;
          const db = sample.b - rgb.b;
          const dist = Math.sqrt(dr * dr + dg * dg + db * db);

          if (dist <= tol) {
            consecutive += 1;
            if (consecutive >= minFrames) {
              resolve({
                elementId: id,
                state: el.state,
                logical: { x: el.x, y: el.y },
                actualRgb: { r: sample.r, g: sample.g, b: sample.b },
                targetRgb: rgb,
                distance: Math.round(dist * 100) / 100,
                framesChecked,
                elapsedMs: Math.round(performance.now() - startedAt),
                paintedSeq: snapshot.seq
              });
              return;
            }
          } else {
            consecutive = 0;
          }

          if (performance.now() - startedAt > timeout) {
            reject(
              new Error(
                `Element "${id}" center rgb(${sample.r},${sample.g},${sample.b}) did not match rgb(${rgb.r},${rgb.g},${rgb.b}) (dist=${dist.toFixed(1)}, frames=${framesChecked}, state=${el.state})`
              )
            );
            return;
          }

          window.requestAnimationFrame(check);
        }

        window.requestAnimationFrame(check);
      }),
    { id: elementId, rgb: targetRgb, tol: tolerance, minFrames: minConsecutiveFrames, timeout: timeoutMs }
  );
}

/**
 * Waits inside requestAnimationFrame until a fixed logical canvas point matches `expectedHex`.
 */
export async function waitForPointPixelColor(page, logicalX, logicalY, expectedHex, options = {}) {
  return page.evaluate(
    async ({ x, y, color, opts }) => window.Q1CanvasApp.waitForPixelColor(x, y, color, opts),
    { x: logicalX, y: logicalY, color: expectedHex, opts: options }
  );
}

/**
 * Performs a bounded, circuit-breaker-guarded hover on a dynamic element and verifies
 * its painted RGB transition via requestAnimationFrame.
 */
export async function performControlledHover(page, elementId, expectedHoverHex) {
  const breaker = new AutomationCircuitBreaker({ failureThreshold: 3, cooldownMs: 400 });
  return breaker.execute(`hover:${elementId}`, async () => {
    const target = await getElementViewportPoint(page, elementId);
    await page.mouse.move(target.viewport.x, target.viewport.y);
    return waitForElementPixelColor(page, elementId, expectedHoverHex, { timeoutMs: 2500 });
  });
}

/**
 * Performs a bounded, circuit-breaker-guarded click on a moving element and verifies
 * its painted active RGB transition via requestAnimationFrame.
 */
export async function performControlledClick(page, elementId, expectedActiveHex) {
  const breaker = new AutomationCircuitBreaker({ failureThreshold: 3, cooldownMs: 400 });
  return breaker.execute(`click:${elementId}`, async () => {
    const target = await getElementViewportPoint(page, elementId);
    await page.mouse.move(target.viewport.x, target.viewport.y);
    const cursor = await getEventCursor(page);
    await page.mouse.click(target.viewport.x, target.viewport.y);
    const ack = await waitForTelemetryEvent(page, 'action_ack', {
      sinceSeq: cursor,
      action: 'click',
      timeoutMs: 3500
    });
    if (!ack.result?.hit) {
      throw new Error(`Click missed moving target "${elementId}"`);
    }
    const pixel = await waitForElementPixelColor(page, elementId, expectedActiveHex, { timeoutMs: 2500 });
    return { ack, pixel, target };
  });
}

/**
 * Performs a controlled multi-step drag of a draggable element into a target logical coordinate,
 * verifying the dragging pixel color mid-drag via requestAnimationFrame.
 */
export async function performControlledDrag(page, elementId, targetLogical, expectedDraggingHex = '#fb923c') {
  const start = await getElementViewportPoint(page, elementId);
  const destination = await page.evaluate(
    ({ x, y }) => window.Q1CanvasApp.logicalToViewport(x, y),
    targetLogical
  );

  await page.mouse.move(start.viewport.x, start.viewport.y);
  await page.mouse.down();

  const midX = (start.viewport.x + destination.x) / 2;
  const midY = (start.viewport.y + destination.y) / 2;
  await page.mouse.move(midX, midY, { steps: 10 });

  const midDragPixel = await waitForElementPixelColor(page, elementId, expectedDraggingHex, {
    minConsecutiveFrames: 1,
    timeoutMs: 2500
  });

  await page.mouse.move(destination.x, destination.y, { steps: 12 });
  const cursor = await getEventCursor(page);
  await page.mouse.up();
  const endAck = await waitForTelemetryEvent(page, 'action_ack', {
    sinceSeq: cursor,
    action: 'drag_end',
    timeoutMs: 5000
  });

  return { start, destination, midDragPixel, endAck };
}
