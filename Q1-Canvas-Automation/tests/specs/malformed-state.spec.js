import { test, expect } from '@playwright/test';
import {
  getEventCursor,
  injectFault,
  resetSceneAndWait,
  waitForAppReady,
  waitForElementPixelColor,
  waitForTelemetryEvent
} from '../helpers/canvasSync.js';

const MALFORMED_MODES = [
  'malformed_nan',
  'malformed_raw_nan',
  'malformed_infinity',
  'malformed_raw_infinity',
  'malformed_null',
  'malformed_negative_radius',
  'malformed_oob',
  'malformed_string'
];

test.describe('Q1 Malformed Mathematical State Resilience', () => {
  test('rejects every malformed math payload class without uncaught errors or canvas corruption', async ({
    page,
    request
  }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await waitForAppReady(page);
    await resetSceneAndWait(page, request);

    // Raise threshold so we can test all 8 malformed classes consecutively without tripping mid-loop.
    await page.evaluate(() => {
      window.Q1CanvasApp.configureCircuitBreaker({ failureThreshold: 20 });
    });

    const before = await page.evaluate(() => window.Q1CanvasApp.getTelemetry());

    for (const mode of MALFORMED_MODES) {
      const cursor = await getEventCursor(page);
      await injectFault(request, mode);
      const evt = await waitForTelemetryEvent(page, 'malformed_rejected', {
        sinceSeq: cursor,
        timeoutMs: 4000
      });
      expect(evt.type).toBe('malformed_rejected');
    }

    const after = await page.evaluate(() => window.Q1CanvasApp.getTelemetry());
    expect(after.malformedFramesDropped - before.malformedFramesDropped).toBe(MALFORMED_MODES.length);
    expect(after.rejectedReasons.length).toBeGreaterThanOrEqual(MALFORMED_MODES.length);
    expect(pageErrors).toEqual([]);

    // Confirm WebSocket stayed connected and canvas still contains valid finite element coordinates & pixels.
    await expect(page.getByTestId('connection-status')).toHaveText('CONNECTED');
    const snapshot = await page.evaluate(() => window.Q1CanvasApp.getSceneSnapshot());
    for (const el of snapshot.elements) {
      expect(Number.isFinite(el.x)).toBe(true);
      expect(Number.isFinite(el.y)).toBe(true);
      expect(el.radius).toBeGreaterThan(0);
      expect(el.width).toBeGreaterThan(0);
      expect(el.height).toBeGreaterThan(0);
    }

    const alphaPixel = await waitForElementPixelColor(page, 'node-alpha', '#22d3ee', { timeoutMs: 3000 });
    expect(alphaPixel.distance).toBeLessThanOrEqual(22);
  });
});
