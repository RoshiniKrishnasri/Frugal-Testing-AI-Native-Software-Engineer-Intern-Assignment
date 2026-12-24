import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import {
  findColorCentroidByRaf,
  getElementViewportPoint,
  getServerState,
  performControlledClick,
  performControlledDrag,
  performControlledHover,
  resetSceneAndWait,
  waitForAppReady,
  waitForElementPixelColor,
  waitForPointPixelColor
} from '../helpers/canvasSync.js';

const SCREENSHOT_DIR = path.resolve('test-results/screenshots');

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

test.describe('Q1 Dynamic Canvas Automation & rAF Pixel Detection', () => {
  test('detects dynamic element position and pixel centroid drift via WebSocket + rAF', async ({ page, request }) => {
    await waitForAppReady(page);
    const resetSnap = await resetSceneAndWait(page, request);

    const before = await findColorCentroidByRaf(page, '#22d3ee');
    const targetSeq = resetSnap.seq + 6;

    await page.evaluate(
      async ({ minEpoch, minSeq }) => {
        await window.Q1CanvasApp.waitForNextPaint({ minEpoch, minSeq, timeoutMs: 5000 });
      },
      { minEpoch: resetSnap.epoch, minSeq: targetSeq }
    );

    const after = await findColorCentroidByRaf(page, '#22d3ee');
    const driftPx = Math.hypot(after.logical.x - before.logical.x, after.logical.y - before.logical.y);

    expect(driftPx).toBeGreaterThan(8);
    expect(after.framesChecked).toBeGreaterThanOrEqual(1);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-dynamic-drift.png'), fullPage: true });
  });

  test('executes controlled hover on moving node-gamma and detects colour revert via rAF', async ({ page, request }) => {
    await waitForAppReady(page);
    await resetSceneAndWait(page, request);

    const hoverResult = await performControlledHover(page, 'node-gamma', '#e879f9');
    expect(hoverResult.state).toBe('hover');
    expect(hoverResult.distance).toBeLessThanOrEqual(22);

    const serverState = await getServerState(request);
    const gamma = serverState.snapshot.elements.find((e) => e.id === 'node-gamma');
    expect(gamma.hoverCount).toBeGreaterThanOrEqual(1);

    // Move pointer away into empty corner and confirm revert to idle blue (#3b82f6).
    const corner = await page.evaluate(() => window.Q1CanvasApp.logicalToViewport(30, 30));
    await page.mouse.move(corner.x, corner.y);
    const reverted = await waitForElementPixelColor(page, 'node-gamma', '#3b82f6', { timeoutMs: 3000 });
    expect(reverted.state).toBe('idle');
  });

  test('executes controlled click on moving node-alpha using dynamic coordinates', async ({ page, request }) => {
    await waitForAppReady(page);
    await resetSceneAndWait(page, request);

    const clickResult = await performControlledClick(page, 'node-alpha', '#facc15');
    expect(clickResult.ack.result.hit).toBe(true);
    expect(clickResult.ack.result.elementId).toBe('node-alpha');
    expect(clickResult.pixel.state).toBe('active');
    expect(clickResult.pixel.actualRgb.r).toBeGreaterThan(220);
    expect(clickResult.pixel.actualRgb.g).toBeGreaterThan(180);

    const serverState = await getServerState(request);
    const alpha = serverState.snapshot.elements.find((e) => e.id === 'node-alpha');
    expect(alpha.clickCount).toBeGreaterThanOrEqual(1);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-node-alpha-clicked.png'), fullPage: true });
  });

  test('executes controlled drag-and-drop of node-beta into drop-zone with rAF verification', async ({
    page,
    request
  }) => {
    await waitForAppReady(page);
    await resetSceneAndWait(page, request);

    const dragResult = await performControlledDrag(page, 'node-beta', { x: 775, y: 365 }, '#fb923c');
    expect(dragResult.midDragPixel.state).toBe('dragging');
    expect(dragResult.endAck.result.droppedInZone).toBe(true);

    const betaDropped = await waitForElementPixelColor(page, 'node-beta', '#22c55e', { timeoutMs: 3000 });
    expect(betaDropped.state).toBe('dropped');

    // Sample interior corner of drop-zone (away from centered node-beta and top label).
    const zoneColor = await waitForPointPixelColor(page, 700, 315, '#10b981', {
      tolerance: 22,
      minConsecutiveFrames: 2,
      timeoutMs: 3000
    });
    expect(zoneColor.matched).toBe(true);

    const serverState = await getServerState(request);
    expect(serverState.snapshot.dropZone.active).toBe(true);
    expect(serverState.snapshot.dropZone.occupiedBy).toBe('node-beta');
    expect(serverState.snapshot.counters.dropsCompleted).toBeGreaterThanOrEqual(1);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-drag-drop-complete.png'), fullPage: true });
  });

  test('recalculates coordinates accurately after viewport resize using pure pixel centroid discovery', async ({
    page,
    request
  }) => {
    await waitForAppReady(page);
    await resetSceneAndWait(page, request);

    await page.setViewportSize({ width: 860, height: 600 });
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
        })
    );

    const alphaBefore = await getElementViewportPoint(page, 'node-alpha');
    expect(alphaBefore.rect.width).toBeLessThan(900);

    // Pure visual localization: no state snapshot coordinates passed to mouse.click().
    const centroid = await findColorCentroidByRaf(page, '#22d3ee');
    await page.mouse.click(centroid.viewport.x, centroid.viewport.y);

    const activePixel = await waitForElementPixelColor(page, 'node-alpha', '#facc15', { timeoutMs: 3000 });
    expect(activePixel.state).toBe('active');
    expect(activePixel.distance).toBeLessThanOrEqual(22);
  });
});
