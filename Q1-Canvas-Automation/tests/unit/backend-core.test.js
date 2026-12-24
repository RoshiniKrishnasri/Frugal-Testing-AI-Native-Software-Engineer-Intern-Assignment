import assert from 'node:assert/strict';
import test from 'node:test';
import { CanvasSimulation } from '../../backend/src/simulation.js';
import { NetworkEmulator } from '../../backend/src/networkEmulator.js';
import { validatePoint, validateElementState } from '../../backend/src/stateValidator.js';
import { validateStateSnapshot } from '../../frontend/js/mathValidator.js';
import { CircuitBreaker, CB_STATES } from '../../frontend/js/circuitBreaker.js';

test('backend stateValidator rejects NaN, Infinity, null, negative radius, and OOB points', () => {
  assert.equal(validatePoint(100, 200).valid, true);
  assert.equal(validatePoint(Number.NaN, 200).valid, false);
  assert.equal(validatePoint(Number.POSITIVE_INFINITY, 200).valid, false);
  assert.equal(validatePoint(9999, 200).valid, false);

  const validEl = { id: 'a', x: 100, y: 100, vx: 10, vy: 5, radius: 20, width: 40, height: 40 };
  assert.equal(validateElementState(validEl).valid, true);
  assert.equal(validateElementState({ ...validEl, radius: -5 }).valid, false);
  assert.equal(validateElementState({ ...validEl, x: null }).valid, false);
});

test('frontend mathValidator rejects malformed mathematical snapshots', () => {
  const sim = new CanvasSimulation();
  const valid = sim.step(Date.now());
  assert.equal(validateStateSnapshot(valid).valid, true);

  const badNan = structuredClone(valid);
  badNan.elements[0].x = 'NaN';
  assert.equal(validateStateSnapshot(badNan).valid, false);

  const badInf = structuredClone(valid);
  badInf.elements[0].vx = Number.POSITIVE_INFINITY;
  assert.equal(validateStateSnapshot(badInf).valid, false);

  const badNull = structuredClone(valid);
  badNull.elements[0].y = null;
  assert.equal(validateStateSnapshot(badNull).valid, false);

  const badRadius = structuredClone(valid);
  badRadius.elements[0].radius = -12;
  assert.equal(validateStateSnapshot(badRadius).valid, false);

  const badOob = structuredClone(valid);
  badOob.elements[0].x = 50000;
  assert.equal(validateStateSnapshot(badOob).valid, false);
});

test('networkEmulator computes deterministic latency/jitter independently per client and records drop stats', () => {
  const emulator = new NetworkEmulator();
  const config = { baseLatencyMs: 100, jitterMs: 50, deterministicJitter: true, dropProbability: 0, reorderProbability: 0 };
  const d1 = emulator.computeDelayMs(config);
  const d2 = emulator.computeDelayMs(config);
  assert.equal(d1, 150);
  assert.equal(d2, 60);

  // Two concurrent clients must each get the full alternating sequence (never split odd/even slots)
  assert.equal(emulator.computeDelayMs(config, 'client-a'), 150);
  assert.equal(emulator.computeDelayMs(config, 'client-b'), 150);
  assert.equal(emulator.computeDelayMs(config, 'client-a'), 60);
  assert.equal(emulator.computeDelayMs(config, 'client-b'), 60);
  emulator.removeClient('client-a');
  emulator.removeClient('client-b');

  const droppedResult = emulator.dispatch(
    '{"test":true}',
    { ...config, dropProbability: 1 },
    () => assert.fail('Should have been dropped')
  );
  assert.equal(droppedResult.dropped, true);
  assert.equal(emulator.getStats().dropped, 1);
  emulator.resetStats();
  assert.equal(emulator.getStats().dropped, 0);
  assert.equal(emulator.computeDelayMs(config, 'client-a'), 150);
  emulator.clearPending();
});

test('simulation handles drag locks, drop zone completion, and epoch resets', () => {
  const sim = new CanvasSimulation();
  const snap1 = sim.step(1000);
  const beta = snap1.elements.find((e) => e.id === 'node-beta');

  const start = sim.handleDragStart('c1', beta.x, beta.y, 'node-beta');
  assert.equal(start.started, true);
  assert.equal(sim.handleDragStart('c2', beta.x, beta.y, 'node-beta').ok, false);

  const moved = sim.handleDragMove('c1', 760, 350, 'node-beta');
  assert.equal(moved.moved, true);
  const ended = sim.handleDragEnd('c1', 760, 350, 'node-beta');
  assert.equal(ended.droppedInZone, true);
  assert.equal(sim.dropZone.active, true);

  const resetSnap = sim.reset({ incrementEpoch: true });
  assert.equal(resetSnap.epoch, 2);
  assert.equal(resetSnap.dropZone.active, false);

  sim.step(1050);
  sim.step(1100);
  const staleFault = sim.createFault('stale_frame');
  assert.equal(staleFault.kind, 'json');
  assert.equal(staleFault.payload.flags.reset, undefined);
  assert.equal(staleFault.payload.flags.syntheticFault, 'stale_frame');
});

test('circuitBreaker transitions CLOSED -> OPEN -> HALF_OPEN -> CLOSED', async () => {
  const transitions = [];
  const cb = new CircuitBreaker({
    failureThreshold: 2,
    cooldownMs: 40,
    halfOpenSuccessThreshold: 2,
    onStateChange: (entry) => transitions.push(`${entry.from}->${entry.to}`)
  });

  assert.equal(cb.state, CB_STATES.CLOSED);
  cb.recordFailure('err 1');
  assert.equal(cb.state, CB_STATES.CLOSED);
  cb.recordFailure('err 2');
  assert.equal(cb.state, CB_STATES.OPEN);
  assert.equal(cb.allowRequest(), false);

  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(cb.state, CB_STATES.HALF_OPEN);
  assert.equal(cb.allowRequest(), true);
  cb.recordSuccess();
  assert.equal(cb.state, CB_STATES.HALF_OPEN);
  cb.recordSuccess();
  assert.equal(cb.state, CB_STATES.CLOSED);
  assert.deepEqual(transitions, ['CLOSED->OPEN', 'OPEN->HALF_OPEN', 'HALF_OPEN->CLOSED']);
});

test('circuitBreaker sliding failure window trips even when valid frames interleave', () => {
  const cb = new CircuitBreaker({ failureThreshold: 3, failureWindowMs: 2000, cooldownMs: 50 });
  cb.recordFailure('bad 1');
  cb.recordSuccess();
  cb.recordFailure('bad 2');
  cb.recordSuccess();
  assert.equal(cb.state, CB_STATES.CLOSED);
  cb.recordFailure('bad 3');
  assert.equal(cb.state, CB_STATES.OPEN);
  cb.clearCooldownTimer();
});
