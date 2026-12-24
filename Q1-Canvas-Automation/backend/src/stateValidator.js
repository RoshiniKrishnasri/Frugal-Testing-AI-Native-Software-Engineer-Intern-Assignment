/**
 * Strict mathematical and structural validators for canvas state updates
 * and inbound pointer coordinates. Prevents NaN, Infinity, non-numeric,
 * and out-of-bounds corruption from mutating simulation state.
 */

import { CANVAS_BOUNDS } from './config.js';

export function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Validates a logical canvas point sent by a client pointer event.
 */
export function validatePoint(x, y, bounds = CANVAS_BOUNDS) {
  if (!isFiniteNumber(x) || !isFiniteNumber(y)) {
    return { valid: false, reason: `Non-finite coordinates: x=${String(x)}, y=${String(y)}` };
  }
  // Allow slight margin around the canvas border for edge drags.
  const margin = 60;
  if (
    x < -margin ||
    x > bounds.width + margin ||
    y < -margin ||
    y > bounds.height + margin
  ) {
    return {
      valid: false,
      reason: `Coordinates out of logical bounds: (${x}, ${y})`
    };
  }
  return { valid: true, x, y };
}

/**
 * Validates an element state snapshot before emitting or accepting.
 */
export function validateElementState(el, bounds = CANVAS_BOUNDS) {
  if (!el || typeof el !== 'object') {
    return { valid: false, reason: 'Element must be an object' };
  }
  if (typeof el.id !== 'string' || el.id.length === 0) {
    return { valid: false, reason: 'Element id must be a non-empty string' };
  }
  const requiredFinite = ['x', 'y', 'vx', 'vy', 'radius', 'width', 'height'];
  for (const field of requiredFinite) {
    if (!isFiniteNumber(el[field])) {
      return { valid: false, reason: `Field "${field}" is not a finite number: ${String(el[field])}` };
    }
  }
  if (el.radius <= 0 || el.width <= 0 || el.height <= 0) {
    return { valid: false, reason: 'Element dimensions and radius must be positive' };
  }
  const maxExtent = Math.max(bounds.width, bounds.height) * 2;
  if (Math.abs(el.x) > maxExtent || Math.abs(el.y) > maxExtent) {
    return { valid: false, reason: `Element position out of range: (${el.x}, ${el.y})` };
  }
  return { valid: true };
}
