/**
 * Authoritative dynamic HTML5 Canvas scene simulation.
 * Advances synthetic moving elements, manages hover/click/drag state machines,
 * tracks epoch & sequence numbers for stale-frame detection, and synthesizes
 * controlled faults (stale frames, out-of-order bursts, malformed math payloads).
 */

import {
  CANVAS_BOUNDS,
  DEFAULT_SIM_CONFIG,
  createInitialDropZone,
  createInitialElements,
  sanitizeConfigPatch
} from './config.js';
import { validatePoint } from './stateValidator.js';

export class CanvasSimulation {
  constructor(initialConfig = {}) {
    this.bounds = { ...CANVAS_BOUNDS };
    const { config } = sanitizeConfigPatch(initialConfig, DEFAULT_SIM_CONFIG);
    this.config = config;
    this.elements = createInitialElements();
    this.dropZone = createInitialDropZone();
    this.seq = 0;
    this.epoch = 1;
    this.lastStepAt = Date.now();
    this.dragLocks = new Map(); // elementId -> { clientId, offsetX, offsetY }
    this.recentHistory = []; // rolling snapshots for realistic stale-frame replay
    this.eventCounters = {
      hoverEvents: 0,
      clickEvents: 0,
      dragStarts: 0,
      dragMoves: 0,
      dragEnds: 0,
      dropsCompleted: 0,
      rejectedInputs: 0,
      faultsInjected: 0
    };
  }

  /**
   * Advances dynamic element positions using elapsed time delta (dt)
   * clamped to prevent large jumps after process suspension.
   */
  step(now = Date.now()) {
    const rawDtSec = (now - this.lastStepAt) / 1000;
    this.lastStepAt = now;
    const dtSec = Math.min(0.1, Math.max(0, rawDtSec));

    for (const el of this.elements) {
      // Revert temporary click highlight once its display window expires.
      if (el.state === 'active' && el.activeUntil > 0 && now >= el.activeUntil) {
        el.activeUntil = 0;
        el.state = el.droppedInZone ? 'dropped' : 'idle';
        el.color = el.droppedInZone ? el.palette.dropped || el.palette.idle : el.palette.idle;
        el.version += 1;
      }

      if (this.config.paused || !el.moving || this.dragLocks.has(el.id)) {
        continue;
      }

      const speed = this.config.speedMultiplier;
      el.x += el.vx * dtSec * speed;
      el.y += el.vy * dtSec * speed;

      const minX = this.bounds.padding + el.radius;
      const maxX = this.bounds.width - this.bounds.padding - el.radius;
      const minY = this.bounds.padding + el.radius;
      const maxY = this.bounds.height - this.bounds.padding - el.radius;

      if (el.x <= minX) {
        el.x = minX;
        el.vx = Math.abs(el.vx);
      } else if (el.x >= maxX) {
        el.x = maxX;
        el.vx = -Math.abs(el.vx);
      }

      if (el.y <= minY) {
        el.y = minY;
        el.vy = Math.abs(el.vy);
      } else if (el.y >= maxY) {
        el.y = maxY;
        el.vy = -Math.abs(el.vy);
      }

      el.x = Math.round(el.x * 100) / 100;
      el.y = Math.round(el.y * 100) / 100;
    }

    this.seq += 1;
    const snapshot = this.buildSnapshot({ serverTime: now });
    this.recordHistory(snapshot);
    return snapshot;
  }

  recordHistory(snapshot) {
    this.recentHistory.push(structuredClone(snapshot));
    if (this.recentHistory.length > 40) {
      this.recentHistory.shift();
    }
  }

  buildSnapshot({ serverTime = Date.now(), flags = {} } = {}) {
    const publicElements = this.elements.map((el) => ({
      id: el.id,
      label: el.label,
      shape: el.shape,
      x: el.x,
      y: el.y,
      radius: el.radius,
      width: el.width,
      height: el.height,
      vx: el.vx,
      vy: el.vy,
      draggable: el.draggable,
      moving: el.moving,
      state: el.state,
      color: el.color,
      palette: { ...el.palette },
      hoverCount: el.hoverCount,
      clickCount: el.clickCount,
      dragCount: el.dragCount,
      droppedInZone: el.droppedInZone,
      version: el.version,
      lastUpdatedBy: el.lastUpdatedBy
    }));

    return {
      type: 'state_update',
      epoch: this.epoch,
      seq: this.seq,
      serverTime,
      bounds: { ...this.bounds },
      config: { ...this.config },
      dropZone: { ...this.dropZone, palette: { ...this.dropZone.palette } },
      elements: publicElements,
      flags: { ...flags },
      counters: { ...this.eventCounters }
    };
  }

  updateConfig(patch) {
    const { config, warnings } = sanitizeConfigPatch(patch, this.config);
    this.config = config;
    return { config: { ...this.config }, warnings };
  }

  reset({ incrementEpoch = true } = {}) {
    if (incrementEpoch) {
      this.epoch += 1;
    }
    this.seq = 0;
    this.elements = createInitialElements();
    this.dropZone = createInitialDropZone();
    this.dragLocks.clear();
    this.recentHistory = [];
    this.lastStepAt = Date.now();
    this.eventCounters = {
      hoverEvents: 0,
      clickEvents: 0,
      dragStarts: 0,
      dragMoves: 0,
      dragEnds: 0,
      dropsCompleted: 0,
      rejectedInputs: 0,
      faultsInjected: 0
    };
    this.seq += 1;
    const snapshot = this.buildSnapshot({ flags: { reset: true } });
    this.recordHistory(snapshot);
    return snapshot;
  }

  hitTest(x, y) {
    // Check topmost rendered elements first (reverse order).
    for (let i = this.elements.length - 1; i >= 0; i -= 1) {
      const el = this.elements[i];
      if (el.shape === 'circle') {
        const dx = x - el.x;
        const dy = y - el.y;
        if (dx * dx + dy * dy <= el.radius * el.radius) {
          return el;
        }
      } else {
        const halfW = el.width / 2;
        const halfH = el.height / 2;
        if (x >= el.x - halfW && x <= el.x + halfW && y >= el.y - halfH && y <= el.y + halfH) {
          return el;
        }
      }
    }
    return null;
  }

  isInsideDropZone(x, y) {
    const z = this.dropZone;
    return x >= z.x && x <= z.x + z.width && y >= z.y && y <= z.y + z.height;
  }

  handlePointerHover(clientId, x, y) {
    const valid = validatePoint(x, y, this.bounds);
    if (!valid.valid) {
      this.eventCounters.rejectedInputs += 1;
      return { ok: false, reason: valid.reason };
    }

    const hit = this.hitTest(x, y);
    let changed = false;

    for (const el of this.elements) {
      if (this.dragLocks.has(el.id)) continue;
      if (el.state === 'active') continue;

      if (hit && el.id === hit.id) {
        if (el.state !== 'hover') {
          el.state = 'hover';
          el.color = el.palette.hover;
          el.hoverCount += 1;
          el.version += 1;
          el.lastUpdatedBy = clientId;
          this.eventCounters.hoverEvents += 1;
          changed = true;
        }
      } else if (el.state === 'hover') {
        el.state = el.droppedInZone ? 'dropped' : 'idle';
        el.color = el.droppedInZone ? el.palette.dropped || el.palette.idle : el.palette.idle;
        el.version += 1;
        changed = true;
      }
    }

    return { ok: true, changed, elementId: hit ? hit.id : null };
  }

  handlePointerClick(clientId, x, y, now = Date.now()) {
    const valid = validatePoint(x, y, this.bounds);
    if (!valid.valid) {
      this.eventCounters.rejectedInputs += 1;
      return { ok: false, reason: valid.reason };
    }

    const hit = this.hitTest(x, y);
    if (!hit) {
      return { ok: true, hit: false, elementId: null };
    }

    hit.state = 'active';
    hit.color = hit.palette.active;
    hit.clickCount += 1;
    hit.version += 1;
    hit.lastUpdatedBy = clientId;
    hit.activeUntil = now + 2000;
    this.eventCounters.clickEvents += 1;

    return { ok: true, hit: true, elementId: hit.id, clickCount: hit.clickCount };
  }

  handleDragStart(clientId, x, y, elementId = null) {
    const valid = validatePoint(x, y, this.bounds);
    if (!valid.valid) {
      this.eventCounters.rejectedInputs += 1;
      return { ok: false, reason: valid.reason };
    }

    const hit = elementId
      ? this.elements.find((e) => e.id === elementId)
      : this.hitTest(x, y);

    if (!hit || !hit.draggable) {
      return { ok: true, started: false, elementId: null };
    }

    const existingLock = this.dragLocks.get(hit.id);
    if (existingLock && existingLock.clientId !== clientId) {
      return { ok: false, started: false, reason: 'Element locked by another client' };
    }

    this.dragLocks.set(hit.id, {
      clientId,
      offsetX: hit.x - x,
      offsetY: hit.y - y
    });
    hit.state = 'dragging';
    hit.color = hit.palette.dragging;
    hit.dragCount += 1;
    hit.version += 1;
    hit.lastUpdatedBy = clientId;
    this.eventCounters.dragStarts += 1;

    return { ok: true, started: true, elementId: hit.id };
  }

  handleDragMove(clientId, x, y, elementId = null) {
    const valid = validatePoint(x, y, this.bounds);
    if (!valid.valid) {
      this.eventCounters.rejectedInputs += 1;
      return { ok: false, reason: valid.reason };
    }

    const targetId = elementId || this.findLockedElementForClient(clientId);
    if (!targetId) {
      return { ok: true, moved: false };
    }

    const lock = this.dragLocks.get(targetId);
    if (!lock || lock.clientId !== clientId) {
      return { ok: false, moved: false, reason: 'No active drag lock for client' };
    }

    const el = this.elements.find((e) => e.id === targetId);
    if (!el) return { ok: false, moved: false, reason: 'Element not found' };

    const minX = this.bounds.padding + el.width / 2;
    const maxX = this.bounds.width - this.bounds.padding - el.width / 2;
    const minY = this.bounds.padding + el.height / 2;
    const maxY = this.bounds.height - this.bounds.padding - el.height / 2;

    el.x = Math.round(Math.min(maxX, Math.max(minX, x + lock.offsetX)) * 100) / 100;
    el.y = Math.round(Math.min(maxY, Math.max(minY, y + lock.offsetY)) * 100) / 100;
    el.state = 'dragging';
    el.color = el.palette.dragging;
    el.version += 1;
    el.lastUpdatedBy = clientId;
    this.eventCounters.dragMoves += 1;

    return { ok: true, moved: true, elementId: el.id, x: el.x, y: el.y };
  }

  handleDragEnd(clientId, x, y, elementId = null) {
    const targetId = elementId || this.findLockedElementForClient(clientId);
    if (!targetId) {
      return { ok: true, ended: false };
    }

    const lock = this.dragLocks.get(targetId);
    if (!lock || lock.clientId !== clientId) {
      return { ok: false, ended: false, reason: 'No active drag lock for client' };
    }

    const el = this.elements.find((e) => e.id === targetId);
    this.dragLocks.delete(targetId);
    if (!el) return { ok: false, ended: false, reason: 'Element not found' };

    if (validatePoint(x, y, this.bounds).valid) {
      const minX = this.bounds.padding + el.width / 2;
      const maxX = this.bounds.width - this.bounds.padding - el.width / 2;
      const minY = this.bounds.padding + el.height / 2;
      const maxY = this.bounds.height - this.bounds.padding - el.height / 2;
      el.x = Math.round(Math.min(maxX, Math.max(minX, x + lock.offsetX)) * 100) / 100;
      el.y = Math.round(Math.min(maxY, Math.max(minY, y + lock.offsetY)) * 100) / 100;
    }

    const insideZone = this.isInsideDropZone(el.x, el.y);
    el.droppedInZone = insideZone;

    if (insideZone) {
      el.state = 'dropped';
      el.color = el.palette.dropped || el.palette.idle;
      this.dropZone.occupiedBy = el.id;
      this.dropZone.active = true;
      this.dropZone.color = this.dropZone.palette.active;
      this.eventCounters.dropsCompleted += 1;
    } else {
      if (this.dropZone.occupiedBy === el.id) {
        this.dropZone.occupiedBy = null;
        this.dropZone.active = false;
        this.dropZone.color = this.dropZone.palette.idle;
      }
      el.state = 'idle';
      el.color = el.palette.idle;
    }

    el.version += 1;
    el.lastUpdatedBy = clientId;
    this.eventCounters.dragEnds += 1;

    return { ok: true, ended: true, elementId: el.id, droppedInZone: insideZone, x: el.x, y: el.y };
  }

  releaseClientLocks(clientId) {
    for (const [elId, lock] of this.dragLocks.entries()) {
      if (lock.clientId === clientId) {
        this.dragLocks.delete(elId);
        const el = this.elements.find((e) => e.id === elId);
        if (el && el.state === 'dragging') {
          el.state = el.droppedInZone ? 'dropped' : 'idle';
          el.color = el.droppedInZone ? el.palette.dropped || el.palette.idle : el.palette.idle;
        }
      }
    }
  }

  findLockedElementForClient(clientId) {
    for (const [elId, lock] of this.dragLocks.entries()) {
      if (lock.clientId === clientId) return elId;
    }
    return null;
  }

  /**
   * Generates a synthetic fault payload for resilience, stale-frame,
   * and malformed-math validation tests.
   * Returns `{ kind, rawText?, payload?, delayMs?, isBurst?, messages? }`.
   */
  createFault(mode) {
    this.eventCounters.faultsInjected += 1;
    const now = Date.now();
    const baseSnapshot = this.buildSnapshot({ serverTime: now, flags: { syntheticFault: mode } });

    switch (mode) {
      case 'stale_frame': {
        const older =
          this.recentHistory.length >= 2
            ? structuredClone(this.recentHistory[0])
            : { ...baseSnapshot, seq: Math.max(0, this.seq - 5) };
        older.seq = Math.max(0, this.seq - 10);
        older.serverTime = now - Math.max(this.config.maxFrameAgeMs + 500, 2500);
        // Never inherit reset flag from history; stale replay must be rejected by seq/age guards.
        older.flags = { syntheticFault: 'stale_frame' };
        return { kind: 'json', payload: older };
      }

      case 'stale_epoch': {
        const oldEpoch = structuredClone(baseSnapshot);
        oldEpoch.epoch = Math.max(0, this.epoch - 1);
        oldEpoch.seq = this.seq + 500;
        oldEpoch.flags = { syntheticFault: 'stale_epoch' };
        return { kind: 'json', payload: oldEpoch };
      }

      case 'expired_frame': {
        this.seq += 1;
        const expired = this.buildSnapshot({
          serverTime: now - (this.config.maxFrameAgeMs + 1200),
          flags: { syntheticFault: 'expired_frame' }
        });
        return { kind: 'json', payload: expired };
      }

      case 'out_of_order_burst': {
        // Send a future-ish seq first, then older seqs after it to trigger out-of-order rejection.
        const msgNew = this.buildSnapshot({ serverTime: now, flags: { syntheticFault: 'ooo_new' } });
        msgNew.seq = this.seq + 3;
        const msgOld1 = this.buildSnapshot({ serverTime: now - 150, flags: { syntheticFault: 'ooo_old_1' } });
        msgOld1.seq = this.seq + 1;
        const msgOld2 = this.buildSnapshot({ serverTime: now - 100, flags: { syntheticFault: 'ooo_old_2' } });
        msgOld2.seq = this.seq + 2;
        this.seq += 3;
        return {
          kind: 'burst',
          messages: [
            { raw: JSON.stringify(msgNew), delayMs: 0 },
            { raw: JSON.stringify(msgOld1), delayMs: 35 },
            { raw: JSON.stringify(msgOld2), delayMs: 70 }
          ]
        };
      }

      case 'malformed_nan': {
        this.seq += 1;
        const frame = structuredClone(baseSnapshot);
        frame.seq = this.seq;
        frame.elements[0].x = 'NaN';
        frame.elements[0].y = 'NaN';
        return { kind: 'json', payload: frame };
      }

      case 'malformed_raw_nan': {
        // Raw JSON syntax violation mimicking unguarded JS template/token serialization of NaN.
        const rawText = `{"type":"state_update","epoch":${this.epoch},"seq":${this.seq + 1},"serverTime":${now},"elements":[{"id":"node-alpha","x":NaN,"y":120}]}`;
        return { kind: 'raw', rawText };
      }

      case 'malformed_infinity': {
        this.seq += 1;
        const frame = structuredClone(baseSnapshot);
        frame.seq = this.seq;
        frame.elements[0].vx = 'Infinity';
        frame.elements[0].y = '-Infinity';
        return { kind: 'json', payload: frame };
      }

      case 'malformed_raw_infinity': {
        const rawText = `{"type":"state_update","epoch":${this.epoch},"seq":${this.seq + 1},"serverTime":${now},"elements":[{"id":"node-alpha","x":Infinity,"y":-Infinity}]}`;
        return { kind: 'raw', rawText };
      }

      case 'malformed_null': {
        this.seq += 1;
        const frame = structuredClone(baseSnapshot);
        frame.seq = this.seq;
        frame.elements[0].x = null;
        frame.elements[0].y = null;
        frame.elements[0].radius = null;
        return { kind: 'json', payload: frame };
      }

      case 'malformed_negative_radius': {
        this.seq += 1;
        const frame = structuredClone(baseSnapshot);
        frame.seq = this.seq;
        frame.elements[0].radius = -25;
        frame.elements[1].width = 0;
        return { kind: 'json', payload: frame };
      }

      case 'malformed_oob': {
        this.seq += 1;
        const frame = structuredClone(baseSnapshot);
        frame.seq = this.seq;
        frame.elements[0].x = 999999;
        frame.elements[0].y = -50000;
        return { kind: 'json', payload: frame };
      }

      case 'malformed_string': {
        this.seq += 1;
        const frame = structuredClone(baseSnapshot);
        frame.seq = this.seq;
        frame.elements[0].x = 'corrupt-coordinate';
        frame.elements[0].radius = 'large';
        return { kind: 'json', payload: frame };
      }

      case 'repaint_stall': {
        return {
          kind: 'json',
          payload: {
            type: 'repaint_stall',
            durationMs: 280,
            serverTime: now
          }
        };
      }

      default:
        return null;
    }
  }
}
