/**
 * Strict mathematical validator for incoming WebSocket canvas state updates.
 * Protects the Canvas 2D renderer against NaN, Infinity, -Infinity, null,
 * non-numeric strings, negative dimensions, and out-of-bounds geometry.
 */

export function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

export function validateStateSnapshot(snapshot, bounds = { width: 960, height: 540 }) {
  if (!snapshot || typeof snapshot !== 'object') {
    return { valid: false, reason: 'Snapshot is not an object' };
  }

  if (!isFiniteNumber(snapshot.epoch) || snapshot.epoch < 0) {
    return { valid: false, reason: `Invalid epoch: ${String(snapshot.epoch)}` };
  }

  if (!isFiniteNumber(snapshot.seq) || snapshot.seq < 0) {
    return { valid: false, reason: `Invalid seq: ${String(snapshot.seq)}` };
  }

  if (!isFiniteNumber(snapshot.serverTime)) {
    return { valid: false, reason: `Invalid serverTime: ${String(snapshot.serverTime)}` };
  }

  if (!Array.isArray(snapshot.elements) || snapshot.elements.length === 0) {
    return { valid: false, reason: 'Snapshot elements array is missing or empty' };
  }

  const maxExtent = Math.max(bounds.width, bounds.height) * 2;
  const seenIds = new Set();

  for (const el of snapshot.elements) {
    if (!el || typeof el !== 'object') {
      return { valid: false, reason: 'Element entry is not an object' };
    }
    if (typeof el.id !== 'string' || el.id.length === 0) {
      return { valid: false, reason: 'Element missing valid string id' };
    }
    if (seenIds.has(el.id)) {
      return { valid: false, reason: `Duplicate element id: ${el.id}` };
    }
    seenIds.add(el.id);

    for (const field of ['x', 'y', 'vx', 'vy', 'radius', 'width', 'height']) {
      if (!isFiniteNumber(el[field])) {
        return {
          valid: false,
          reason: `Malformed math value for ${el.id}.${field}: ${JSON.stringify(el[field])}`
        };
      }
    }

    if (el.radius <= 0 || el.width <= 0 || el.height <= 0) {
      return {
        valid: false,
        reason: `Non-positive geometry for ${el.id}: r=${el.radius}, w=${el.width}, h=${el.height}`
      };
    }

    if (Math.abs(el.x) > maxExtent || Math.abs(el.y) > maxExtent) {
      return {
        valid: false,
        reason: `Out-of-bounds coordinates for ${el.id}: (${el.x}, ${el.y})`
      };
    }

    if (Math.abs(el.vx) > 10000 || Math.abs(el.vy) > 10000) {
      return {
        valid: false,
        reason: `Extreme velocity for ${el.id}: (${el.vx}, ${el.vy})`
      };
    }
  }

  if (snapshot.dropZone) {
    const z = snapshot.dropZone;
    for (const field of ['x', 'y', 'width', 'height']) {
      if (!isFiniteNumber(z[field])) {
        return { valid: false, reason: `Malformed dropZone.${field}: ${String(z[field])}` };
      }
    }
    if (z.width <= 0 || z.height <= 0) {
      return { valid: false, reason: 'Drop zone dimensions must be positive' };
    }
  }

  return { valid: true };
}
