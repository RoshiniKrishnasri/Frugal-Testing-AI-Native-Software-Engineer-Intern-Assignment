/**
 * requestAnimationFrame-driven synchronization and pixel color detection helpers.
 * Avoids fixed sleeps by synchronizing directly with browser repaint cycles.
 */

export function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = Number.parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

export function colorDistance(a, b) {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Waits for at least one fresh paint cycle where rendered seq >= minSeq,
 * followed by a second rAF to confirm browser paint commitment.
 */
export function waitForNextPaint(renderer, { minEpoch = null, minSeq = 0, timeoutMs = 4000 } = {}) {
  const startedAt = performance.now();
  const targetEpoch = minEpoch === null ? renderer.lastPaintedEpoch : minEpoch;
  return new Promise((resolve, reject) => {
    function step() {
      const epochOk =
        renderer.lastPaintedEpoch > targetEpoch ||
        (renderer.lastPaintedEpoch === targetEpoch && renderer.lastPaintedSeq >= minSeq);
      if (epochOk && !renderer.pendingSnapshot && performance.now() >= renderer.stallUntil) {
        window.requestAnimationFrame(() => {
          resolve({
            epoch: renderer.lastPaintedEpoch,
            seq: renderer.lastPaintedSeq,
            paintCount: renderer.paintCount,
            elapsedMs: Math.round(performance.now() - startedAt)
          });
        });
        return;
      }

      if (performance.now() - startedAt > timeoutMs) {
        reject(
          new Error(
            `Timed out waiting for paint epoch>=${targetEpoch} seq>=${minSeq} (current epoch=${renderer.lastPaintedEpoch}, seq=${renderer.lastPaintedSeq})`
          )
        );
        return;
      }

      window.requestAnimationFrame(step);
    }

    window.requestAnimationFrame(step);
  });
}

/**
 * Polls a logical canvas coordinate inside requestAnimationFrame until its RGB
 * color matches the expected color within tolerance for `minConsecutiveFrames`.
 */
export function waitForPixelColor(renderer, logicalX, logicalY, expectedHexOrRgb, options = {}) {
  const target = typeof expectedHexOrRgb === 'string' ? hexToRgb(expectedHexOrRgb) : expectedHexOrRgb;
  const tolerance = options.tolerance ?? 18;
  const minConsecutiveFrames = options.minConsecutiveFrames ?? 2;
  const timeoutMs = options.timeoutMs ?? 4000;
  const startedAt = performance.now();
  let consecutive = 0;
  let framesChecked = 0;

  return new Promise((resolve, reject) => {
    function check() {
      framesChecked += 1;
      const sample = renderer.samplePixel(logicalX, logicalY);
      const distance = colorDistance(sample, target);

      if (distance <= tolerance) {
        consecutive += 1;
        if (consecutive >= minConsecutiveFrames) {
          resolve({
            matched: true,
            actualRgb: { r: sample.r, g: sample.g, b: sample.b },
            targetRgb: target,
            distance: Math.round(distance * 100) / 100,
            framesChecked,
            elapsedMs: Math.round(performance.now() - startedAt),
            paintedSeq: renderer.lastPaintedSeq
          });
          return;
        }
      } else {
        consecutive = 0;
      }

      if (performance.now() - startedAt > timeoutMs) {
        reject(
          new Error(
            `Pixel (${Math.round(logicalX)}, ${Math.round(logicalY)}) did not match rgb(${target.r},${target.g},${target.b}); last=rgb(${sample.r},${sample.g},${sample.b}), dist=${distance.toFixed(1)}, frames=${framesChecked}`
          )
        );
        return;
      }

      window.requestAnimationFrame(check);
    }

    window.requestAnimationFrame(check);
  });
}
