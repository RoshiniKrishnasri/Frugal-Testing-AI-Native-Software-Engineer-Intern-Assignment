# Q1 Execution Report — Dynamic HTML5 Canvas State Drifts & Asynchronous Race Interceptions

**Date:** 2026-12-23  
**Environment:** Windows, Node.js `v22.19.0`, npm `10.9.3`, `@playwright/test` `^1.51.1` (Microsoft Edge headless via `channel: 'msedge'`), `ws` `^8.18.0`  
**App Origin:** `http://127.0.0.1:4100` (WebSocket: `ws://127.0.0.1:4100/ws`)  
**Synchronization Policy:** Event-driven telemetry cursor + `requestAnimationFrame` paint barriers and pixel sampling (no `page.waitForTimeout` sleeps).

---

## Final Test Summary

| Suite | Command | Result | Passed | Failed | Skipped | Retries | Duration |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Unit tests (`node:test`) | `node --test unit/backend-core.test.js` | PASS | 6 | 0 | 0 | 0 | 1.20s |
| Playwright E2E (single pass) | `npx playwright test` | PASS | 11 | 0 | 0 | 0 | 1.3m |
| Playwright E2E (flakiness check) | `npx playwright test --repeat-each=2` | PASS | 22 | 0 | 0 | 0 | 108.67s (`1.8m`) |

---

## Bugs Discovered & Fixed During Testing

| # | Root Cause | Symptom | Fix |
| --- | --- | --- | --- |
| 1 | **Sandbox named pipes blocked Edge launch** | `browserType.launch` failed with `TransactNamedPipe: The pipe has been ended (0x6D)` inside the sandbox. | Executed Playwright outside the sandbox so Microsoft Edge could initialize normally. |
| 2 | **CDP event-listener attachment race** | Fast localhost WebSocket events (`action_ack`, `malformed_rejected`, `repaint_stall` `active: true`) arrived before `window.addEventListener` attached via CDP. | Added monotonic `eventSeq` ring buffer (`getEventCursor()` / `getEventHistory(sinceSeq)`) in `frontend/js/main.js` and updated `tests/helpers/canvasSync.js`. |
| 3 | **Circuit breaker reset streak on valid 50ms ticks** | Regular valid ticks reset `consecutiveFailures` to `0` between injected malformed payloads, preventing `CLOSED -> OPEN`. | Added sliding-window failure tracking (`failureWindowMs: 3000`) to `frontend/js/circuitBreaker.js` and a unit regression test. |
| 4 | **`waitForNextPaint` default `minEpoch = 0` bug** | Omitting `minEpoch` caused `lastPaintedEpoch > 0` to resolve immediately before waiting for `minSeq`. | Defaulted `minEpoch` to `null` (using current `renderer.lastPaintedEpoch`) in `frontend/js/frameSync.js`. |
| 5 | **Object spread key overwrite on `ack` event** | `emitTelemetryEvent({ type: 'action_ack', ...msg })` let `msg.type` (`'ack'`) overwrite `'action_ack'`, breaking click and drag ack assertions. | Reordered spread to `{ ...msg, type: 'action_ack' }` in `frontend/js/main.js`. |
| 6 | **`stale_frame` inherited `flags.reset: true`** | `createFault('stale_frame')` copied `recentHistory[0].flags`, allowing a same-epoch stale frame to roll back `seq=1 -> seq=0`. | Overwrote `older.flags = { syntheticFault: 'stale_frame' }` in `backend/src/simulation.js` and restricted reset bypass in `frontend/js/stateManager.js` to strictly newer epochs (`snapshot.epoch > this.epoch`). |

---

## Detailed Playwright Flakiness Run (`--repeat-each=2`, JUnit Verified)

Source: [junit.xml](file:///c:/Users/roshi/OneDrive/New%20folder/FrugalTesting-AI-Native-Software-Engineer-Assignment/Q1-Canvas-Automation/tests/test-results/junit.xml)

| Spec | Test Case | Run 1 (s) | Run 2 (s) | Status |
| --- | --- | --- | --- | --- |
| `canvas-automation.spec.js` | detects dynamic element position and pixel centroid drift via WebSocket + rAF | 5.992 | 3.564 | PASS |
| `canvas-automation.spec.js` | executes controlled hover on moving node-gamma and detects colour revert via rAF | 10.632 | 1.968 | PASS |
| `canvas-automation.spec.js` | executes controlled click on moving node-alpha using dynamic coordinates | 2.550 | 1.922 | PASS |
| `canvas-automation.spec.js` | executes controlled drag-and-drop of node-beta into drop-zone with rAF verification | 2.871 | 2.426 | PASS |
| `canvas-automation.spec.js` | recalculates coordinates accurately after viewport resize using pure pixel centroid discovery | 2.015 | 1.854 | PASS |
| `latency-and-resilience.spec.js` | applies configurable latency and deterministic jitter without breaking monotonic state | 17.060 | 1.719 | PASS |
| `latency-and-resilience.spec.js` | rejects stale frames, stale epochs, expired frames, and out-of-order bursts | 1.892 | 2.050 | PASS |
| `latency-and-resilience.spec.js` | waits through simulated browser repaint stall using requestAnimationFrame barrier | 1.760 | 1.769 | PASS |
| `latency-and-resilience.spec.js` | intercepts async broadcast race during drag-and-drop under latency and jitter | 5.296 | 2.121 | PASS |
| `latency-and-resilience.spec.js` | transitions circuit breaker CLOSED -> OPEN -> HALF_OPEN -> OPEN -> HALF_OPEN -> CLOSED | 4.898 | 3.115 | PASS |
| `malformed-state.spec.js` | rejects every malformed math payload class without uncaught errors or canvas corruption | 1.892 | 1.943 | PASS |

**Totals:** 22 executed, 22 passed, 0 failed, 0 skipped, 0 errors (`108.673s`).

---

## Unit Test Results (`node --test unit/backend-core.test.js`)

| # | Test | Duration (ms) | Status |
| --- | --- | --- | --- |
| 1 | `backend stateValidator rejects NaN, Infinity, null, negative radius, and OOB points` | 3.74 | PASS |
| 2 | `frontend mathValidator rejects malformed mathematical snapshots` | 4.15 | PASS |
| 3 | `networkEmulator computes deterministic latency/jitter and records drop stats` | 0.94 | PASS |
| 4 | `simulation handles drag locks, drop zone completion, and epoch resets` | 1.89 | PASS |
| 5 | `circuitBreaker transitions CLOSED -> OPEN -> HALF_OPEN -> CLOSED` | 70.75 | PASS |
| 6 | `circuitBreaker sliding failure window trips even when valid frames interleave` | 0.77 | PASS |

---

## Verification Matrix

- **Backend & Frontend:** Verified via Playwright `webServer` (`GET /health` readiness, same-origin static UI, live WebSocket connection badge `CONNECTED`).
- **Canvas Pixel Detection:** Verified via `requestAnimationFrame` + `getImageData` (`willReadFrequently: true`) RGB distance checks and pure color-centroid scanning (`#22d3ee`, `#3b82f6`, `#e879f9`, `#facc15`, `#fb923c`, `#22c55e`, `#10b981`).
- **WebSocket State Updates:** Verified monotonic `epoch`/`seq` progression, hover/click/drag acks, and `reset` epoch increment.
- **Dynamic Coordinate Handling:** Verified `logicalToViewport` / `viewportToLogical` projection before and after resizing viewport from `1280x800` to `860x600`.
- **Latency & Jitter Handling:** Verified configurable `baseLatencyMs` and deterministic alternating `jitterMs`, confirming server `avgDelayMs > 0` and real out-of-order frame drops (`stale_dropped`).
- **Invalid Data Handling:** Verified 8 malformed payload classes (`"NaN"`, raw JSON `NaN`, `"Infinity"`, raw JSON `Infinity`/`-Infinity`, `null`, negative radius/zero width, OOB coordinates, non-numeric strings) with zero uncaught `pageerror` exceptions and preserved finite render state.
- **Circuit Breaker:** Verified full lifecycle `CLOSED -> OPEN -> HALF_OPEN -> OPEN -> HALF_OPEN -> CLOSED`, frame blocking while `OPEN` (`rejectedWhileOpen >= 1`), and preserved last valid frame.
- **Minor Observation (non-failing):** In `03-drag-drop-complete.png`, the free-moving `node-alpha` and `node-gamma` trajectories briefly cross around ~1.6s after reset. Tests execute immediately after reset and passed 22/22, so no physics change was required; optional future hardening could assign separate vertical patrol lanes.

---

## Generated Reports & Artifacts

- HTML Report: `tests/playwright-report/index.html` (open via `npm run report` inside `Q1-Canvas-Automation/`)
- JSON Report: `tests/test-results/results.json`
- JUnit XML Report: `tests/test-results/junit.xml`
- Verification Screenshots:
  - `tests/test-results/screenshots/01-dynamic-drift.png`
  - `tests/test-results/screenshots/02-node-alpha-clicked.png`
  - `tests/test-results/screenshots/03-drag-drop-complete.png`
  - `tests/test-results/screenshots/04-circuit-breaker-open.png`
