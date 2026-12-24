/**
 * Three-state Circuit Breaker (CLOSED -> OPEN -> HALF_OPEN -> CLOSED).
 * Shields the canvas renderer from repeated malformed frames, parse errors,
 * or sustained state corruption bursts, then probes safely for recovery.
 */

export const CB_STATES = Object.freeze({
  CLOSED: 'CLOSED',
  OPEN: 'OPEN',
  HALF_OPEN: 'HALF_OPEN'
});

export class CircuitBreaker {
  constructor(options = {}) {
    this.failureThreshold = options.failureThreshold ?? 3;
    this.failureWindowMs = options.failureWindowMs ?? 3000;
    this.cooldownMs = options.cooldownMs ?? 1500;
    this.halfOpenSuccessThreshold = options.halfOpenSuccessThreshold ?? 2;
    this.onStateChange = options.onStateChange ?? (() => {});

    this.state = CB_STATES.CLOSED;
    this.consecutiveFailures = 0;
    this.failureTimestamps = [];
    this.halfOpenSuccesses = 0;
    this.totalFailures = 0;
    this.totalSuccesses = 0;
    this.rejectedWhileOpen = 0;
    this.tripCount = 0;
    this.openedAt = 0;
    this.lastReason = 'Healthy — accepting valid state frames';
    this.cooldownTimer = null;
    this.history = [];
  }

  clearCooldownTimer() {
    if (this.cooldownTimer) {
      clearTimeout(this.cooldownTimer);
      this.cooldownTimer = null;
    }
  }

  scheduleCooldown() {
    this.clearCooldownTimer();
    this.cooldownTimer = setTimeout(() => {
      this.cooldownTimer = null;
      if (this.state === CB_STATES.OPEN) {
        this.transitionTo(CB_STATES.HALF_OPEN, 'Cooldown elapsed — probing recovery');
      }
    }, this.cooldownMs);
  }

  transitionTo(nextState, reason) {
    const prevState = this.state;
    if (prevState === nextState && nextState !== CB_STATES.OPEN) {
      this.lastReason = reason;
      return;
    }

    this.state = nextState;
    this.lastReason = reason;

    if (nextState === CB_STATES.OPEN) {
      this.openedAt = Date.now();
      this.tripCount += 1;
      this.halfOpenSuccesses = 0;
      this.scheduleCooldown();
    } else if (nextState === CB_STATES.HALF_OPEN) {
      this.halfOpenSuccesses = 0;
    } else if (nextState === CB_STATES.CLOSED) {
      this.clearCooldownTimer();
      this.consecutiveFailures = 0;
      this.failureTimestamps = [];
      this.halfOpenSuccesses = 0;
    }

    const entry = {
      from: prevState,
      to: nextState,
      reason,
      timestamp: Date.now()
    };
    this.history.push(entry);
    if (this.history.length > 25) {
      this.history.shift();
    }

    this.onStateChange(entry, this.getSnapshot());
  }

  /**
   * Returns true if an incoming frame is permitted through the breaker.
   * Rejects immediately while OPEN and increments `rejectedWhileOpen`.
   */
  allowRequest() {
    if (this.state === CB_STATES.OPEN) {
      if (Date.now() - this.openedAt >= this.cooldownMs) {
        this.transitionTo(CB_STATES.HALF_OPEN, 'Cooldown elapsed — probing recovery');
        return true;
      }
      this.rejectedWhileOpen += 1;
      return false;
    }
    return true;
  }

  recordSuccess() {
    this.totalSuccesses += 1;
    if (this.state === CB_STATES.HALF_OPEN) {
      this.halfOpenSuccesses += 1;
      if (this.halfOpenSuccesses >= this.halfOpenSuccessThreshold) {
        this.transitionTo(
          CB_STATES.CLOSED,
          `Recovered after ${this.halfOpenSuccesses} valid probe frames`
        );
      }
    } else if (this.state === CB_STATES.CLOSED) {
      this.consecutiveFailures = 0;
    }
  }

  pruneFailureWindow(now = Date.now()) {
    const cutoff = now - this.failureWindowMs;
    this.failureTimestamps = this.failureTimestamps.filter((ts) => ts >= cutoff);
  }

  recordFailure(reason = 'Validation failure') {
    const now = Date.now();
    this.totalFailures += 1;
    this.consecutiveFailures += 1;
    this.failureTimestamps.push(now);
    this.pruneFailureWindow(now);
    this.lastReason = reason;

    if (this.state === CB_STATES.HALF_OPEN) {
      this.transitionTo(CB_STATES.OPEN, `Probe failed: ${reason}`);
      return;
    }

    if (
      this.state === CB_STATES.CLOSED &&
      (this.consecutiveFailures >= this.failureThreshold ||
        this.failureTimestamps.length >= this.failureThreshold)
    ) {
      this.transitionTo(
        CB_STATES.OPEN,
        `Tripped after ${this.failureTimestamps.length} failures within ${this.failureWindowMs}ms: ${reason}`
      );
    }
  }

  trip(reason = 'Manual trip') {
    this.transitionTo(CB_STATES.OPEN, reason);
  }

  reset(reason = 'Manual reset') {
    this.transitionTo(CB_STATES.CLOSED, reason);
  }

  getSnapshot() {
    this.pruneFailureWindow();
    return {
      state: this.state,
      consecutiveFailures: this.consecutiveFailures,
      windowFailures: this.failureTimestamps.length,
      failureWindowMs: this.failureWindowMs,
      failureThreshold: this.failureThreshold,
      halfOpenSuccesses: this.halfOpenSuccesses,
      halfOpenSuccessThreshold: this.halfOpenSuccessThreshold,
      totalFailures: this.totalFailures,
      totalSuccesses: this.totalSuccesses,
      rejectedWhileOpen: this.rejectedWhileOpen,
      tripCount: this.tripCount,
      cooldownMs: this.cooldownMs,
      lastReason: this.lastReason,
      history: [...this.history]
    };
  }
}
