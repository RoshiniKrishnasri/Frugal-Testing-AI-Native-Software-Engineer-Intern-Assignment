/**
 * Client-side authoritative state reconciler.
 * Handles monotonic epoch/seq stale-frame filtering, clock-adjusted age checks,
 * malformed payload rejection, circuit-breaker gating, and optimistic local
 * drag locks so delayed broadcasts cannot snap dragged elements backward.
 */

import { validateStateSnapshot } from './mathValidator.js';

export class StateManager {
  constructor({ circuitBreaker, onEvent = () => {}, onStateApplied = () => {} }) {
    this.circuitBreaker = circuitBreaker;
    this.onEvent = onEvent;
    this.onStateApplied = onStateApplied;

    this.epoch = 0;
    this.lastAppliedSeq = 0;
    this.bounds = { width: 960, height: 540 };
    this.config = { maxFrameAgeMs: 1500, paused: false, baseLatencyMs: 0, jitterMs: 0, deterministicJitter: false };
    this.currentSnapshot = null;

    this.clockOffsetMs = 0;
    this.lastRttMs = 0;
    this.lastFrameAgeMs = 0;

    this.activeDrag = null; // { elementId, offsetX, offsetY, x, y }
    this.pendingDragEnd = null; // { elementId, x, y, droppedInZone, setAt }

    this.metrics = {
      acceptedFrames: 0,
      staleFramesDropped: 0,
      expiredFramesDropped: 0,
      malformedFramesDropped: 0,
      rejectedReasons: []
    };
  }

  updateClockSync(rttMs, serverTime) {
    if (!Number.isFinite(rttMs) || !Number.isFinite(serverTime)) return;
    this.lastRttMs = Math.round(rttMs);
    const estimatedNow = Date.now() - rttMs / 2;
    this.clockOffsetMs = Math.round(serverTime - estimatedNow);
  }

  updateConfig(config) {
    if (config && typeof config === 'object') {
      this.config = { ...this.config, ...config };
    }
  }

  recordRejection(category, reason, sample = null) {
    this.metrics.rejectedReasons.push({
      category,
      reason,
      sample,
      timestamp: Date.now()
    });
    if (this.metrics.rejectedReasons.length > 30) {
      this.metrics.rejectedReasons.shift();
    }
  }

  handleParseError(error, rawPreview = '') {
    this.metrics.malformedFramesDropped += 1;
    const reason = `JSON parse error: ${error.message}`;
    this.recordRejection('parse_error', reason, String(rawPreview).slice(0, 120));
    this.circuitBreaker.recordFailure(reason);
    this.onEvent({ type: 'malformed_rejected', severity: 'danger', message: reason });
    return { accepted: false, reason: 'parse_error' };
  }

  /**
   * Processes an incoming server state_update message through:
   * 1. Math & structural validation
   * 2. Circuit breaker gate
   * 3. Epoch / monotonic sequence check (stale / out-of-order rejection)
   * 4. Age-based expiry check
   * 5. Optimistic drag lock reconciliation
   */
  ingestSnapshot(snapshot) {
    const validation = validateStateSnapshot(snapshot, this.bounds);
    if (!validation.valid) {
      this.metrics.malformedFramesDropped += 1;
      this.recordRejection('malformed', validation.reason, { seq: snapshot?.seq, epoch: snapshot?.epoch });
      this.circuitBreaker.recordFailure(validation.reason);
      this.onEvent({
        type: 'malformed_rejected',
        severity: 'danger',
        message: `Rejected malformed frame: ${validation.reason}`
      });
      return { accepted: false, reason: 'malformed', detail: validation.reason };
    }

    if (!this.circuitBreaker.allowRequest()) {
      this.onEvent({
        type: 'circuit_rejected',
        severity: 'danger',
        message: `Circuit OPEN — blocked frame epoch=${snapshot.epoch} seq=${snapshot.seq}`
      });
      return { accepted: false, reason: 'circuit_open' };
    }

    const isReset = Boolean(snapshot.flags && snapshot.flags.reset);
    const isNewEpochReset = isReset && snapshot.epoch > this.epoch;

    if (snapshot.epoch < this.epoch) {
      this.metrics.staleFramesDropped += 1;
      const msg = `Dropped stale epoch frame (frame epoch=${snapshot.epoch} < current=${this.epoch})`;
      this.recordRejection('stale_epoch', msg, { seq: snapshot.seq, epoch: snapshot.epoch });
      this.onEvent({ type: 'stale_dropped', severity: 'warn', message: msg });
      return { accepted: false, reason: 'stale_epoch' };
    }

    if (snapshot.epoch === this.epoch && snapshot.seq <= this.lastAppliedSeq && !isNewEpochReset) {
      this.metrics.staleFramesDropped += 1;
      const msg = `Dropped out-of-order/stale frame (seq=${snapshot.seq} <= last=${this.lastAppliedSeq})`;
      this.recordRejection('stale_seq', msg, { seq: snapshot.seq, epoch: snapshot.epoch });
      this.onEvent({ type: 'stale_dropped', severity: 'warn', message: msg });
      return { accepted: false, reason: 'stale_seq' };
    }

    const estimatedServerNow = Date.now() + this.clockOffsetMs;
    const frameAgeMs = Math.max(0, Math.round(estimatedServerNow - snapshot.serverTime));
    this.lastFrameAgeMs = frameAgeMs;
    const maxAgeMs = snapshot.config?.maxFrameAgeMs ?? this.config.maxFrameAgeMs ?? 1500;

    if (!isNewEpochReset && !snapshot.flags?.welcome && frameAgeMs > maxAgeMs) {
      this.metrics.expiredFramesDropped += 1;
      const msg = `Dropped expired frame (age=${frameAgeMs}ms > max=${maxAgeMs}ms, seq=${snapshot.seq})`;
      this.recordRejection('expired', msg, { seq: snapshot.seq, ageMs: frameAgeMs });
      this.onEvent({ type: 'expired_dropped', severity: 'warn', message: msg });
      return { accepted: false, reason: 'expired' };
    }

    // Valid fresh frame — advance breaker recovery if HALF_OPEN.
    this.circuitBreaker.recordSuccess();

    if (snapshot.epoch > this.epoch || isNewEpochReset) {
      this.epoch = snapshot.epoch;
      this.activeDrag = null;
      this.pendingDragEnd = null;
    }

    this.lastAppliedSeq = snapshot.seq;
    if (snapshot.bounds) {
      this.bounds = { ...snapshot.bounds };
    }
    if (snapshot.config) {
      this.config = { ...this.config, ...snapshot.config };
    }

    // Clone snapshot so optimistic drag overrides do not mutate original payload.
    const nextSnapshot = structuredClone(snapshot);
    this.applyDragOverrides(nextSnapshot);

    this.currentSnapshot = nextSnapshot;
    this.metrics.acceptedFrames += 1;

    if (isReset) {
      this.onEvent({
        type: 'scene_reset',
        severity: 'success',
        message: `Scene reset (epoch=${nextSnapshot.epoch}, seq=${nextSnapshot.seq})`
      });
    }

    this.onStateApplied(nextSnapshot);
    return { accepted: true, epoch: nextSnapshot.epoch, seq: nextSnapshot.seq };
  }

  applyDragOverrides(snapshot) {
    if (this.activeDrag) {
      const target = snapshot.elements.find((el) => el.id === this.activeDrag.elementId);
      if (target) {
        target.x = this.activeDrag.x;
        target.y = this.activeDrag.y;
        target.state = 'dragging';
        target.color = target.palette?.dragging || '#fb923c';
      }
    } else if (this.pendingDragEnd) {
      const target = snapshot.elements.find((el) => el.id === this.pendingDragEnd.elementId);
      if (target) {
        target.x = this.pendingDragEnd.x;
        target.y = this.pendingDragEnd.y;
        target.droppedInZone = this.pendingDragEnd.droppedInZone;
        target.state = this.pendingDragEnd.droppedInZone ? 'dropped' : 'idle';
        target.color = this.pendingDragEnd.droppedInZone
          ? target.palette?.dropped || '#22c55e'
          : target.palette?.idle || target.color;
      }
    }
  }

  beginLocalDrag(elementId, x, y, offsetX, offsetY) {
    this.activeDrag = { elementId, x, y, offsetX, offsetY };
    this.pendingDragEnd = null;
    if (this.currentSnapshot) {
      const target = this.currentSnapshot.elements.find((el) => el.id === elementId);
      if (target) {
        target.x = x;
        target.y = y;
        target.state = 'dragging';
        target.color = target.palette?.dragging || '#fb923c';
        this.onStateApplied(this.currentSnapshot);
      }
    }
  }

  moveLocalDrag(x, y) {
    if (!this.activeDrag || !this.currentSnapshot) return null;
    const target = this.currentSnapshot.elements.find((el) => el.id === this.activeDrag.elementId);
    if (!target) return null;

    const minX = 24 + target.width / 2;
    const maxX = this.bounds.width - 24 - target.width / 2;
    const minY = 24 + target.height / 2;
    const maxY = this.bounds.height - 24 - target.height / 2;
    const clampedX = Math.round(Math.min(maxX, Math.max(minX, x + this.activeDrag.offsetX)) * 100) / 100;
    const clampedY = Math.round(Math.min(maxY, Math.max(minY, y + this.activeDrag.offsetY)) * 100) / 100;

    this.activeDrag.x = clampedX;
    this.activeDrag.y = clampedY;
    target.x = clampedX;
    target.y = clampedY;
    target.state = 'dragging';
    target.color = target.palette?.dragging || '#fb923c';
    this.onStateApplied(this.currentSnapshot);
    return { elementId: target.id, x: clampedX, y: clampedY };
  }

  endLocalDrag() {
    if (!this.activeDrag || !this.currentSnapshot) return null;
    const { elementId, x, y } = this.activeDrag;
    const zone = this.currentSnapshot.dropZone;
    const inside =
      zone && x >= zone.x && x <= zone.x + zone.width && y >= zone.y && y <= zone.y + zone.height;

    this.activeDrag = null;
    this.pendingDragEnd = { elementId, x, y, droppedInZone: Boolean(inside), setAt: Date.now() };

    const target = this.currentSnapshot.elements.find((el) => el.id === elementId);
    if (target) {
      target.droppedInZone = Boolean(inside);
      target.state = inside ? 'dropped' : 'idle';
      target.color = inside ? target.palette?.dropped || '#22c55e' : target.palette?.idle || target.color;
    }
    if (zone && inside) {
      zone.occupiedBy = elementId;
      zone.active = true;
      zone.color = zone.palette?.active || '#10b981';
    }
    this.onStateApplied(this.currentSnapshot);
    return { elementId, x, y, droppedInZone: Boolean(inside) };
  }

  clearPendingDragEnd(elementId) {
    if (this.pendingDragEnd && this.pendingDragEnd.elementId === elementId) {
      this.pendingDragEnd = null;
    }
  }

  hitTest(x, y) {
    if (!this.currentSnapshot) return null;
    const elements = this.currentSnapshot.elements;
    for (let i = elements.length - 1; i >= 0; i -= 1) {
      const el = elements[i];
      if (el.shape === 'circle') {
        const dx = x - el.x;
        const dy = y - el.y;
        if (dx * dx + dy * dy <= el.radius * el.radius) return el;
      } else {
        const hw = el.width / 2;
        const hh = el.height / 2;
        if (x >= el.x - hw && x <= el.x + hw && y >= el.y - hh && y <= el.y + hh) return el;
      }
    }
    return null;
  }

  getTelemetry() {
    return {
      epoch: this.epoch,
      lastAppliedSeq: this.lastAppliedSeq,
      lastRttMs: this.lastRttMs,
      lastFrameAgeMs: this.lastFrameAgeMs,
      ...this.metrics,
      circuitBreaker: this.circuitBreaker.getSnapshot(),
      activeDrag: this.activeDrag ? { ...this.activeDrag } : null,
      pendingDragEnd: this.pendingDragEnd ? { ...this.pendingDragEnd } : null,
      counters: this.currentSnapshot?.counters ? { ...this.currentSnapshot.counters } : null
    };
  }
}
