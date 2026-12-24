# Q1 — Dynamic HTML5 Canvas State Drifts & Asynchronous Race Interceptions

Complete local demonstration application and automated verification suite for Q1.

## Architecture

```text
Q1-Canvas-Automation/
├── backend/
│   ├── package.json
│   └── src/
│       ├── config.js           # Canvas bounds, palettes, default simulation/network settings
│       ├── stateValidator.js   # Finite-number and boundary validation
│       ├── networkEmulator.js  # Configurable latency, random/deterministic jitter, drop, reorder
│       ├── simulation.js       # Authoritative element physics, drag locks, epoch/seq, fault injection
│       ├── staticServer.js     # Same-origin static file server for frontend/
│       └── server.js           # HTTP REST API + WebSocket broadcast server
├── frontend/
│   ├── index.html              # Interactive Canvas lab & telemetry UI
│   ├── styles.css              # Dark engineering dashboard styling
│   └── js/
│       ├── mathValidator.js    # Rejects NaN, Infinity, null, strings, negative/OOB geometry
│       ├── circuitBreaker.js   # 3-state circuit breaker (CLOSED -> OPEN -> HALF_OPEN -> CLOSED)
│       ├── stateManager.js     # Monotonic seq/epoch guard, expiry guard, optimistic drag locks
│       ├── canvasRenderer.js   # 2D Canvas renderer with dynamic projection & repaint stall sim
│       ├── frameSync.js        # requestAnimationFrame paint barriers & pixel color sampling
│       ├── wsClient.js         # WebSocket wrapper with ping/pong clock sync & raw parse guard
│       └── main.js             # Wiring between DOM, WebSocket, renderer, breaker, and telemetry
└── tests/
    ├── playwright.config.js    # Uses Chrome/Edge channel on Windows or Playwright Chromium
    ├── helpers/
    │   ├── canvasSync.js       # Event-driven & rAF pixel helpers (no waitForTimeout sleeps)
    │   └── circuitBreaker.js   # Bounded automation-side retry breaker
    ├── specs/
    │   ├── canvas-automation.spec.js
    │   ├── latency-and-resilience.spec.js
    │   └── malformed-state.spec.js
    └── unit/
        └── backend-core.test.js
```

## Quick Start

1. Install dependencies:
   ```bash
   cd backend && npm install
   cd ../tests && npm install
   cd ..
   ```
2. Optional environment configuration: see [backend/.env.example](./backend/.env.example) (`HOST`, `PORT`).
3. Run the local demo application (`http://127.0.0.1:4100`):
   ```bash
   npm start
   ```
4. Run unit + Playwright end-to-end tests:
   ```bash
   npm test
   ```
5. Open the Playwright HTML report:
   ```bash
   npm run report
   ```

## Fault Modes Available

Use the **Fault Injection Lab** buttons in the UI or `POST /api/fault` with `{ "mode": "<name>" }`:

- `stale_frame`, `stale_epoch`, `expired_frame`, `out_of_order_burst`, `repaint_stall`
- `malformed_nan`, `malformed_raw_nan`, `malformed_infinity`, `malformed_raw_infinity`, `malformed_null`, `malformed_negative_radius`, `malformed_oob`, `malformed_string`

## Synchronization Strategy

- **No fixed sleeps (`waitForTimeout`)** are used in Playwright specs as synchronization.
- Tests synchronize via:
  - `requestAnimationFrame` paint barriers (`waitForNextPaint`)
  - `requestAnimationFrame` pixel color verification (`getImageData` with `willReadFrequently: true`)
  - Pure visual pixel centroid discovery inside `requestAnimationFrame`
  - Custom DOM telemetry events (`canvas-telemetry`) for WebSocket acks, stale drops, malformed rejections, and circuit-breaker state transitions.
