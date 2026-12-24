/**
 * Shared configuration constants and synthetic initial scene definitions
 * for the Q1 Dynamic HTML5 Canvas simulation backend.
 */

function parsePort(raw, fallback) {
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 65535 ? parsed : fallback;
}

export const SERVER_CONFIG = {
  host: process.env.HOST || '127.0.0.1',
  port: parsePort(process.env.PORT, 4100),
  wsPath: '/ws'
};

export const CANVAS_BOUNDS = {
  width: 960,
  height: 540,
  padding: 24
};

export const COLOR_PALETTE = {
  alpha: {
    idle: '#22d3ee',
    hover: '#f43f5e',
    active: '#facc15',
    dragging: '#fb923c'
  },
  beta: {
    idle: '#f59e0b',
    hover: '#38bdf8',
    active: '#fde047',
    dragging: '#fb923c',
    dropped: '#22c55e'
  },
  gamma: {
    idle: '#3b82f6',
    hover: '#e879f9',
    active: '#facc15',
    dragging: '#fb923c'
  },
  dropZone: {
    idle: '#334155',
    active: '#10b981'
  }
};

export const DEFAULT_SIM_CONFIG = {
  tickIntervalMs: 50,
  speedMultiplier: 1.0,
  paused: false,
  baseLatencyMs: 0,
  jitterMs: 0,
  dropProbability: 0,
  reorderProbability: 0,
  deterministicJitter: false,
  maxFrameAgeMs: 1500
};

/**
 * Creates a fresh deterministic set of synthetic canvas elements.
 * All coordinates are in logical canvas space (960 x 540).
 */
export function createInitialElements() {
  return [
    {
      id: 'node-alpha',
      label: 'Alpha (Click)',
      shape: 'circle',
      x: 220,
      y: 180,
      radius: 34,
      width: 68,
      height: 68,
      vx: 115,
      vy: 78,
      draggable: true,
      moving: true,
      state: 'idle',
      color: COLOR_PALETTE.alpha.idle,
      palette: { ...COLOR_PALETTE.alpha },
      hoverCount: 0,
      clickCount: 0,
      dragCount: 0,
      droppedInZone: false,
      version: 1,
      lastUpdatedBy: 'system',
      activeUntil: 0
    },
    {
      id: 'node-beta',
      label: 'Beta (Drag)',
      shape: 'rect',
      x: 260,
      y: 365,
      radius: 40,
      width: 84,
      height: 84,
      vx: 0,
      vy: 0,
      draggable: true,
      moving: false,
      state: 'idle',
      color: COLOR_PALETTE.beta.idle,
      palette: { ...COLOR_PALETTE.beta },
      hoverCount: 0,
      clickCount: 0,
      dragCount: 0,
      droppedInZone: false,
      version: 1,
      lastUpdatedBy: 'system',
      activeUntil: 0
    },
    {
      id: 'node-gamma',
      label: 'Gamma (Hover)',
      shape: 'circle',
      x: 520,
      y: 190,
      radius: 36,
      width: 72,
      height: 72,
      vx: -72,
      vy: 96,
      draggable: true,
      moving: true,
      state: 'idle',
      color: COLOR_PALETTE.gamma.idle,
      palette: { ...COLOR_PALETTE.gamma },
      hoverCount: 0,
      clickCount: 0,
      dragCount: 0,
      droppedInZone: false,
      version: 1,
      lastUpdatedBy: 'system',
      activeUntil: 0
    }
  ];
}

export function createInitialDropZone() {
  return {
    id: 'drop-zone',
    label: 'DROP ZONE',
    x: 680,
    y: 280,
    width: 190,
    height: 150,
    occupiedBy: null,
    active: false,
    color: COLOR_PALETTE.dropZone.idle,
    palette: { ...COLOR_PALETTE.dropZone }
  };
}

/**
 * Clamps and validates configurable simulation and network parameters.
 */
export function sanitizeConfigPatch(patch, current) {
  const next = { ...current };
  const warnings = [];

  if (patch === null || typeof patch !== 'object') {
    return { config: next, warnings: ['Configuration patch must be an object'] };
  }

  const numericBounds = {
    tickIntervalMs: [20, 2000],
    speedMultiplier: [0, 5],
    baseLatencyMs: [0, 3000],
    jitterMs: [0, 1500],
    dropProbability: [0, 0.95],
    reorderProbability: [0, 1],
    maxFrameAgeMs: [100, 10000]
  };

  for (const [key, [min, max]] of Object.entries(numericBounds)) {
    if (patch[key] === undefined) continue;
    const val = patch[key];
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      warnings.push(`Ignored non-finite value for ${key}`);
      continue;
    }
    next[key] = Math.min(max, Math.max(min, val));
  }

  if (patch.paused !== undefined) {
    if (typeof patch.paused === 'boolean') {
      next.paused = patch.paused;
    } else {
      warnings.push('Ignored non-boolean value for paused');
    }
  }

  if (patch.deterministicJitter !== undefined) {
    if (typeof patch.deterministicJitter === 'boolean') {
      next.deterministicJitter = patch.deterministicJitter;
    } else {
      warnings.push('Ignored non-boolean value for deterministicJitter');
    }
  }

  return { config: next, warnings };
}
