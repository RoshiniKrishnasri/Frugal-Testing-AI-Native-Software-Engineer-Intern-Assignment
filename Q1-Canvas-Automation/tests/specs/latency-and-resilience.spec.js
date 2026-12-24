import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import {
  configureServer,
  getEventCursor,
  getServerState,
  injectFault,
  performControlledDrag,
  resetSceneAndWait,
  waitForAppReady,
  waitForCircuitState,
  waitForElementPixelColor,
  waitForTelemetryEvent
} from '../helpers/canvasSync.js';

const SCREENSHOT_DIR = path.resolve('test-results/screenshots');

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

test.describe('Q1 Latency, Stale Frames, Repaint Stalls & Circuit Breaker', () => {
  test('applies configurable latency and deterministic jitter without breaking monotonic state', async ({
    page,
    request
  }) => {
    await waitForAppReady(page);
    const resetSnap = await resetSceneAndWait(page, request);

    const cursor = await getEventCursor(page);
    await configureServer(request, {
      baseLatencyMs: 120,
      jitterMs: 110,
      deterministicJitter: true,
      tickIntervalMs: 50
    });

    const [staleEvent] = await Promise.all([
      waitForTelemetryEvent(page, 'stale_dropped', {
        sinceSeq: cursor,
        timeoutMs: 6000
      }),
      page.evaluate(
        async ({ minEpoch, minSeq }) => {
          await window.Q1CanvasApp.waitForNextPaint({ minEpoch, minSeq, timeoutMs: 6000 });
        },
        { minEpoch: resetSnap.epoch, minSeq: resetSnap.seq + 4 }
      )
    ]);
    expect(staleEvent.type).toBe('stale_dropped');

    const telemetry = await page.evaluate(() => window.Q1CanvasApp.getTelemetry());
    expect(telemetry.staleFramesDropped).toBeGreaterThanOrEqual(1);
    expect(telemetry.lastAppliedSeq).toBeGreaterThanOrEqual(resetSnap.seq + 4);

    const serverState = await getServerState(request);
    expect(serverState.networkStats.avgDelayMs).toBeGreaterThan(0);
    expect(serverState.networkStats.scheduled).toBeGreaterThan(0);
  });

  test('rejects stale frames, stale epochs, expired frames, and out-of-order bursts', async ({
    page,
    request
  }) => {
    await waitForAppReady(page);
    const resetSnap = await resetSceneAndWait(page, request);

    // Advance seq so stale_frame sits clearly behind lastAppliedSeq.
    await page.evaluate(
      async ({ minEpoch, minSeq }) => {
        await window.Q1CanvasApp.waitForNextPaint({ minEpoch, minSeq, timeoutMs: 4000 });
      },
      { minEpoch: resetSnap.epoch, minSeq: resetSnap.seq + 3 }
    );

    const before = await page.evaluate(() => window.Q1CanvasApp.getTelemetry());

    let cursor = await getEventCursor(page);
    await injectFault(request, 'stale_frame');
    await waitForTelemetryEvent(page, 'stale_dropped', { sinceSeq: cursor, timeoutMs: 4000 });

    cursor = await getEventCursor(page);
    await injectFault(request, 'stale_epoch');
    await waitForTelemetryEvent(page, 'stale_dropped', { sinceSeq: cursor, timeoutMs: 4000 });

    cursor = await getEventCursor(page);
    await injectFault(request, 'expired_frame');
    await waitForTelemetryEvent(page, 'expired_dropped', { sinceSeq: cursor, timeoutMs: 4000 });

    cursor = await getEventCursor(page);
    await injectFault(request, 'out_of_order_burst');
    await waitForTelemetryEvent(page, 'stale_dropped', { sinceSeq: cursor, timeoutMs: 4000 });

    const after = await page.evaluate(() => window.Q1CanvasApp.getTelemetry());
    expect(after.staleFramesDropped).toBeGreaterThanOrEqual(before.staleFramesDropped + 3);
    expect(after.expiredFramesDropped).toBeGreaterThanOrEqual(before.expiredFramesDropped + 1);
    expect(after.lastAppliedSeq).toBeGreaterThanOrEqual(before.lastAppliedSeq);
  });

  test('waits through simulated browser repaint stall using requestAnimationFrame barrier', async ({
    page,
    request
  }) => {
    await waitForAppReady(page);
    await resetSceneAndWait(page, request);

    const cursor = await getEventCursor(page);
    await injectFault(request, 'repaint_stall');
    const stallStart = await waitForTelemetryEvent(page, 'repaint_stall', {
      sinceSeq: cursor,
      timeoutMs: 4000
    });
    expect(stallStart.active).toBe(true);

    const beforeStallPaint = await page.evaluate(() => window.Q1CanvasApp.getTelemetry());
    const paintAfterStall = await page.evaluate(async (minSeq) => {
      return window.Q1CanvasApp.waitForNextPaint({ minSeq, timeoutMs: 5000 });
    }, beforeStallPaint.lastPaintedSeq + 1);

    expect(paintAfterStall.seq).toBeGreaterThan(beforeStallPaint.lastPaintedSeq);
    const afterStall = await page.evaluate(() => window.Q1CanvasApp.getTelemetry());
    expect(afterStall.isStalled).toBe(false);
    expect(afterStall.lastPaintedSeq).toBeGreaterThan(beforeStallPaint.lastPaintedSeq);
  });

  test('intercepts async broadcast race during drag-and-drop under latency and jitter', async ({
    page,
    request
  }) => {
    await waitForAppReady(page);
    await resetSceneAndWait(page, request);

    await configureServer(request, {
      baseLatencyMs: 220,
      jitterMs: 120,
      deterministicJitter: true
    });

    const dragResult = await performControlledDrag(page, 'node-beta', { x: 775, y: 365 }, '#fb923c');
    expect(dragResult.endAck.result.droppedInZone).toBe(true);

    // Wait for 5 subsequent server-broadcast frames to prove node-beta does not snap back.
    const postDropSeq = await page.evaluate(() => window.Q1CanvasApp.getTelemetry().lastPaintedSeq);
    await page.evaluate(
      async (minSeq) => {
        await window.Q1CanvasApp.waitForNextPaint({ minSeq, timeoutMs: 6000 });
      },
      postDropSeq + 5
    );

    const betaPixel = await waitForElementPixelColor(page, 'node-beta', '#22c55e', { timeoutMs: 3000 });
    expect(betaPixel.logical.x).toBeGreaterThan(680);
    expect(betaPixel.logical.x).toBeLessThan(870);
    expect(betaPixel.logical.y).toBeGreaterThan(280);
    expect(betaPixel.logical.y).toBeLessThan(430);
  });

  test('transitions circuit breaker CLOSED -> OPEN -> HALF_OPEN -> OPEN -> HALF_OPEN -> CLOSED', async ({
    page,
    request
  }) => {
    await waitForAppReady(page);
    await resetSceneAndWait(page, request);

    // Shorten cooldown purely for crisp event-driven verification (no sleeps).
    await page.evaluate(() => {
      window.Q1CanvasApp.configureCircuitBreaker({
        failureThreshold: 3,
        cooldownMs: 700,
        halfOpenSuccessThreshold: 2
      });
    });

    const initialCb = await page.evaluate(() => window.Q1CanvasApp.getCircuitBreaker());
    expect(initialCb.state).toBe('CLOSED');

    const paintedBeforeTrip = await page.evaluate(() => window.Q1CanvasApp.getTelemetry().lastPaintedSeq);

    // Inject 3 malformed frames within the sliding window to trip OPEN.
    let cbCursor = await getEventCursor(page);
    await injectFault(request, 'malformed_nan');
    await injectFault(request, 'malformed_infinity');
    await injectFault(request, 'malformed_null');

    const openState = await waitForCircuitState(page, 'OPEN', { sinceSeq: cbCursor, timeoutMs: 4000 });
    expect(openState.tripCount).toBeGreaterThanOrEqual(1);
    await expect(page.getByTestId('circuit-state')).toHaveText('CB: OPEN');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-circuit-breaker-open.png'), fullPage: true });

    // Confirm valid frames arriving while OPEN are blocked.
    const rejectCursor = await getEventCursor(page);
    await waitForTelemetryEvent(page, 'circuit_rejected', { sinceSeq: rejectCursor, timeoutMs: 4000 });
    const blockedSnapshot = await page.evaluate(() => window.Q1CanvasApp.getTelemetry());
    expect(blockedSnapshot.circuitBreaker.rejectedWhileOpen).toBeGreaterThanOrEqual(1);
    expect(blockedSnapshot.lastPaintedSeq).toBeGreaterThanOrEqual(paintedBeforeTrip);

    // Slow periodic ticks before cooldown ends so the HALF_OPEN invalid probe runs deterministically.
    await configureServer(request, { tickIntervalMs: 2000 });

    // Event-driven wait for cooldown -> HALF_OPEN.
    const halfOpen1 = await waitForCircuitState(page, 'HALF_OPEN', { sinceSeq: rejectCursor, timeoutMs: 4000 });
    expect(halfOpen1.state).toBe('HALF_OPEN');

    // Inject invalid probe during HALF_OPEN to confirm immediate re-trip to OPEN.
    cbCursor = await getEventCursor(page);
    await injectFault(request, 'malformed_negative_radius');
    const reopened = await waitForCircuitState(page, 'OPEN', { sinceSeq: cbCursor, timeoutMs: 4000 });
    expect(reopened.tripCount).toBeGreaterThanOrEqual(2);

    // Recover: wait for second cooldown -> HALF_OPEN, restore normal tick rate, confirm CLOSED.
    cbCursor = await getEventCursor(page);
    const halfOpen2 = await waitForCircuitState(page, 'HALF_OPEN', { sinceSeq: cbCursor, timeoutMs: 4000 });
    expect(halfOpen2.state).toBe('HALF_OPEN');
    cbCursor = await getEventCursor(page);
    await configureServer(request, { tickIntervalMs: 50 });

    const closedAgain = await waitForCircuitState(page, 'CLOSED', { sinceSeq: cbCursor, timeoutMs: 5000 });
    expect(closedAgain.state).toBe('CLOSED');
    await expect(page.getByTestId('circuit-state')).toHaveText('CB: CLOSED');
  });
});
