/**
 * Network condition emulator for WebSocket outbound frames.
 * Supports configurable base latency, jitter (random or deterministic alternating),
 * packet drop probability, and intentional out-of-order burst scheduling.
 */

export class NetworkEmulator {
  constructor() {
    this.timers = new Set();
    this.deterministicIndex = 0;
    this.clientIndices = new Map();
    this.stats = {
      scheduled: 0,
      delivered: 0,
      dropped: 0,
      reordered: 0,
      totalDelayMs: 0,
      lastDelayMs: 0
    };
  }

  /**
   * Computes simulated one-way delivery delay in milliseconds.
   * Tracks deterministic jitter indices per clientKey so multiple concurrent
   * clients cannot split odd/even pattern slots and suppress reordering.
   */
  computeDelayMs(config, clientKey = 'default') {
    const base = Math.max(0, config.baseLatencyMs || 0);
    const jitter = Math.max(0, config.jitterMs || 0);
    if (jitter === 0) {
      return Math.round(base);
    }

    let offset;
    if (config.deterministicJitter) {
      // Alternating high/low delay pattern reliably produces out-of-order arrivals per client.
      const pattern = [1, -0.8, 0.9, -1, 0.4, -0.5];
      const currentIdx =
        clientKey === 'default'
          ? this.deterministicIndex
          : (this.clientIndices.get(clientKey) ?? 0);
      offset = pattern[currentIdx % pattern.length] * jitter;
      if (clientKey === 'default') {
        this.deterministicIndex = currentIdx + 1;
      } else {
        this.clientIndices.set(clientKey, currentIdx + 1);
      }
    } else {
      offset = (Math.random() * 2 - 1) * jitter;
    }

    return Math.max(0, Math.round(base + offset));
  }

  /**
   * Schedules delivery of a serialized payload to a send callback.
   * Returns metadata about the scheduled transmission.
   */
  dispatch(payload, config, sendFn, options = {}) {
    const {
      bypassDrop = false,
      delayOverrideMs = null,
      forceReorder = false,
      clientKey = 'default'
    } = options;

    this.stats.scheduled += 1;

    if (!bypassDrop && config.dropProbability > 0 && Math.random() < config.dropProbability) {
      this.stats.dropped += 1;
      return { delivered: false, dropped: true, delayMs: 0 };
    }

    let delayMs =
      delayOverrideMs !== null
        ? Math.max(0, Math.round(delayOverrideMs))
        : this.computeDelayMs(config, clientKey);

    if (forceReorder || (config.reorderProbability > 0 && Math.random() < config.reorderProbability)) {
      delayMs += Math.max(90, (config.tickIntervalMs || 50) * 3);
      this.stats.reordered += 1;
    }

    this.stats.totalDelayMs += delayMs;
    this.stats.lastDelayMs = delayMs;

    if (delayMs === 0) {
      this.stats.delivered += 1;
      sendFn(payload);
      return { delivered: true, dropped: false, delayMs: 0 };
    }

    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.stats.delivered += 1;
      sendFn(payload);
    }, delayMs);

    this.timers.add(timer);
    return { delivered: true, dropped: false, delayMs };
  }

  getStats() {
    const avgDelayMs =
      this.stats.scheduled > 0 ? Math.round(this.stats.totalDelayMs / this.stats.scheduled) : 0;
    return {
      ...this.stats,
      pendingTimers: this.timers.size,
      avgDelayMs
    };
  }

  removeClient(clientKey) {
    this.clientIndices.delete(clientKey);
  }

  resetDeterministicIndices() {
    this.deterministicIndex = 0;
    this.clientIndices.clear();
  }

  resetStats() {
    this.stats = {
      scheduled: 0,
      delivered: 0,
      dropped: 0,
      reordered: 0,
      totalDelayMs: 0,
      lastDelayMs: 0
    };
    this.resetDeterministicIndices();
  }

  clearPending() {
    for (const timer of this.timers) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }
}
