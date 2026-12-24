/**
 * Bounded automation-side circuit breaker used by Playwright helpers
 * to prevent infinite retry loops when moving canvas elements drift
 * during pointer interactions.
 */

export class AutomationCircuitBreaker {
  constructor({ failureThreshold = 3, cooldownMs = 500 } = {}) {
    this.failureThreshold = failureThreshold;
    this.cooldownMs = cooldownMs;
    this.state = 'CLOSED';
    this.failures = 0;
    this.openedAt = 0;
    this.transitions = [];
  }

  recordTransition(to, reason) {
    const entry = { from: this.state, to, reason, at: Date.now() };
    this.state = to;
    this.transitions.push(entry);
  }

  async execute(actionName, fn, { maxAttempts = 3 } = {}) {
    let lastError = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      if (this.state === 'OPEN') {
        if (Date.now() - this.openedAt < this.cooldownMs) {
          throw new Error(`Automation circuit OPEN for "${actionName}"`);
        }
        this.recordTransition('HALF_OPEN', 'Cooldown elapsed before retry');
      }

      try {
        const result = await fn(attempt);
        if (this.state === 'HALF_OPEN') {
          this.recordTransition('CLOSED', `Action "${actionName}" succeeded`);
        }
        this.failures = 0;
        return result;
      } catch (err) {
        lastError = err;
        this.failures += 1;
        if (this.state === 'HALF_OPEN' || this.failures >= this.failureThreshold) {
          this.openedAt = Date.now();
          this.recordTransition('OPEN', `${actionName} failed: ${err.message}`);
          throw err;
        }
      }
    }
    throw lastError || new Error(`Action "${actionName}" failed after ${maxAttempts} attempts`);
  }
}
