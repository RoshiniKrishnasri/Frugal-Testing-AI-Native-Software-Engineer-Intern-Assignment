/**
 * HTML5 Canvas 2D renderer with dynamic coordinate conversion,
 * solid color element centers for deterministic rAF pixel sampling,
 * paint-generation tracking, and simulated repaint stalls.
 */

export class CanvasRenderer {
  constructor(canvas, { onPaint = () => {}, onStallChange = () => {} } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { willReadFrequently: true });
    this.onPaint = onPaint;
    this.onStallChange = onStallChange;

    this.pendingSnapshot = null;
    this.lastPaintedSnapshot = null;
    this.lastPaintedSeq = 0;
    this.lastPaintedEpoch = 0;
    this.paintCount = 0;
    this.rafId = null;
    this.stallUntil = 0;
    this.stallTimer = null;

    this.fpsFrames = 0;
    this.fpsLastSample = performance.now();
    this.fps = 0;
  }

  /**
   * Converts viewport client coordinates into logical canvas pixels (0..width, 0..height),
   * accounting for responsive CSS scaling and scroll offsets.
   */
  viewportToLogical(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  }

  /**
   * Converts logical canvas coordinates into live viewport client coordinates.
   */
  logicalToViewport(logicalX, logicalY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + (logicalX / this.canvas.width) * rect.width,
      y: rect.top + (logicalY / this.canvas.height) * rect.height,
      rect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height
      }
    };
  }

  /**
   * Reads the RGBA pixel tuple at a logical canvas coordinate.
   */
  samplePixel(logicalX, logicalY) {
    const x = Math.max(0, Math.min(this.canvas.width - 1, Math.round(logicalX)));
    const y = Math.max(0, Math.min(this.canvas.height - 1, Math.round(logicalY)));
    const data = this.ctx.getImageData(x, y, 1, 1).data;
    return { r: data[0], g: data[1], b: data[2], a: data[3], x, y };
  }

  triggerRepaintStall(durationMs = 280) {
    const safeDuration = Math.max(50, Math.min(2000, Number(durationMs) || 280));
    this.stallUntil = performance.now() + safeDuration;
    this.onStallChange(true);
    if (this.stallTimer) {
      clearTimeout(this.stallTimer);
    }
    this.stallTimer = setTimeout(() => {
      this.stallTimer = null;
      this.stallUntil = 0;
      this.onStallChange(false);
      this.ensureLoop();
    }, safeDuration);
  }

  schedulePaint(snapshot) {
    this.pendingSnapshot = snapshot;
    this.ensureLoop();
  }

  ensureLoop() {
    if (this.rafId !== null) return;
    this.rafId = window.requestAnimationFrame((ts) => this.renderFrame(ts));
  }

  renderFrame(timestamp) {
    this.rafId = null;

    if (performance.now() < this.stallUntil) {
      // Simulate delayed browser repaint commit without losing incoming state.
      this.ensureLoop();
      return;
    }

    const snapshot = this.pendingSnapshot;
    if (!snapshot) return;
    this.pendingSnapshot = null;

    this.drawScene(snapshot);

    this.lastPaintedSnapshot = snapshot;
    this.lastPaintedSeq = snapshot.seq;
    this.lastPaintedEpoch = snapshot.epoch;
    this.paintCount += 1;

    this.fpsFrames += 1;
    const elapsed = timestamp - this.fpsLastSample;
    if (elapsed >= 500) {
      this.fps = Math.round((this.fpsFrames * 1000) / elapsed);
      this.fpsFrames = 0;
      this.fpsLastSample = timestamp;
    }

    this.onPaint({
      epoch: snapshot.epoch,
      seq: snapshot.seq,
      paintCount: this.paintCount,
      fps: this.fps
    });
  }

  drawScene(snapshot) {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    // Background + crisp engineering grid
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 40; x < w; x += 40) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = 40; y < h; y += 40) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();

    // Inner playable boundary guide
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    // Drop Zone (solid fill so rAF pixel check on interior corner is deterministic)
    const zone = snapshot.dropZone;
    if (zone) {
      ctx.save();
      ctx.fillStyle = zone.color;
      ctx.fillRect(zone.x, zone.y, zone.width, zone.height);
      ctx.strokeStyle = zone.active ? '#6ee7b7' : '#64748b';
      ctx.lineWidth = zone.active ? 3 : 2;
      ctx.setLineDash([8, 5]);
      ctx.strokeRect(zone.x, zone.y, zone.width, zone.height);
      ctx.setLineDash([]);

      // Place zone label along top edge so interior center/corners stay solid color.
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(zone.active ? 'DROP ZONE (ACTIVE)' : zone.label, zone.x + zone.width / 2, zone.y + 8);
      ctx.restore();
    }

    // Dynamic Elements
    // Keep element centers solid-colored (no text overlaid directly on centroid)
    // so requestAnimationFrame getImageData sampling returns pure state RGB.
    for (const el of snapshot.elements) {
      ctx.save();
      ctx.fillStyle = el.color;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = el.state === 'dragging' || el.state === 'active' ? 3 : 1.5;

      if (el.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(el.x, el.y, el.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        const hw = el.width / 2;
        const hh = el.height / 2;
        ctx.fillRect(el.x - hw, el.y - hh, el.width, el.height);
        ctx.strokeRect(el.x - hw, el.y - hh, el.width, el.height);
      }

      // Label underneath shape so the centroid pixel stays uncluttered.
      const labelY = el.shape === 'circle' ? el.y + el.radius + 14 : el.y + el.height / 2 + 14;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 12px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${el.label} [${el.state}]`, el.x, Math.min(h - 10, labelY));
      ctx.restore();
    }

    // Compact canvas corner watermark for visual frame verification
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`EPOCH ${snapshot.epoch} | SEQ ${snapshot.seq}`, 32, 30);
  }
}
