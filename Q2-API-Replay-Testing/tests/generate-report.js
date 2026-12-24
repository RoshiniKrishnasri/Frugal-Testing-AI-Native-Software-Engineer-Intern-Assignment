/**
 * Runs the Q2 Axios test suite programmatically using Node's test runner
 * and writes machine-readable JSON + Markdown execution results from the actual run.
 */

import fs from 'node:fs';
import path from 'node:path';
import { run } from 'node:test';
import { spec } from 'node:test/reporters';

const RESULTS_DIR = path.resolve('reports');
fs.mkdirSync(RESULTS_DIR, { recursive: true });

const records = [];
let totalPassed = 0;
let totalFailed = 0;
const startedAt = Date.now();

const stream = run({
  files: [path.resolve('api-replay.test.js')]
});

stream.on('test:pass', (evt) => {
  if (evt.nesting === 0) {
    totalPassed += 1;
    records.push({
      name: evt.name,
      status: 'PASS',
      durationMs: Math.round((evt.details?.duration_ms ?? 0) * 100) / 100
    });
  }
});

stream.on('test:fail', (evt) => {
  if (evt.nesting === 0) {
    totalFailed += 1;
    records.push({
      name: evt.name,
      status: 'FAIL',
      durationMs: Math.round((evt.details?.duration_ms ?? 0) * 100) / 100,
      error: evt.details?.error?.message || 'Test failed'
    });
  }
});

stream.compose(spec).pipe(process.stdout);

stream.on('end', () => {
  const durationMs = Date.now() - startedAt;
  const summary = {
    generatedAt: new Date().toISOString(),
    nodeVersion: process.version,
    total: records.length,
    passed: totalPassed,
    failed: totalFailed,
    durationMs,
    tests: records
  };

  fs.writeFileSync(path.join(RESULTS_DIR, 'results.json'), JSON.stringify(summary, null, 2));

  if (totalFailed > 0) {
    process.exitCode = 1;
  }
});
