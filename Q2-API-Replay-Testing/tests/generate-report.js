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

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHtmlReport(summary) {
  const rows = summary.tests
    .map(
      (t, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${escapeHtml(t.name)}</td>
        <td><span class="badge ${t.status === 'PASS' ? 'pass' : 'fail'}">${escapeHtml(t.status)}</span></td>
        <td>${t.durationMs.toFixed(2)} ms</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Q2 API Replay Testing Report</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0b1120; color: #e2e8f0; padding: 24px; }
    .wrap { max-width: 980px; margin: 0 auto; }
    .card { background: #111827; border: 1px solid #243247; border-radius: 10px; padding: 18px; margin-bottom: 16px; }
    h1 { margin: 0 0 8px; font-size: 1.25rem; }
    .meta { color: #94a3b8; font-size: 0.85rem; }
    .kpis { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 14px; }
    .kpi { background: #172033; border: 1px solid #243247; border-radius: 8px; padding: 10px 14px; min-width: 120px; }
    .kpi .lbl { display: block; font-size: 0.72rem; color: #94a3b8; text-transform: uppercase; }
    .kpi .val { font-size: 1.2rem; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #243247; }
    th { color: #94a3b8; font-size: 0.78rem; text-transform: uppercase; }
    .badge { padding: 3px 8px; border-radius: 999px; font-size: 0.74rem; font-weight: 700; }
    .pass { background: rgba(34,197,94,.16); color: #4ade80; border: 1px solid rgba(34,197,94,.4); }
    .fail { background: rgba(244,63,94,.16); color: #fb7185; border: 1px solid rgba(244,63,94,.4); }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>Q2 — Axios Cryptographic Replay &amp; Hash-Chain Test Report</h1>
      <div class="meta">Generated: ${escapeHtml(summary.generatedAt)} · Node ${escapeHtml(summary.nodeVersion)} · Duration ${summary.durationMs} ms</div>
      <div class="kpis">
        <div class="kpi"><span class="lbl">Total</span><span class="val">${summary.total}</span></div>
        <div class="kpi"><span class="lbl">Passed</span><span class="val" style="color:#4ade80">${summary.passed}</span></div>
        <div class="kpi"><span class="lbl">Failed</span><span class="val" style="color:#fb7185">${summary.failed}</span></div>
      </div>
    </div>
    <div class="card">
      <table>
        <thead><tr><th>#</th><th>Test Case</th><th>Status</th><th>Duration</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>
</body>
</html>`;
}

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
  fs.writeFileSync(path.join(RESULTS_DIR, 'index.html'), buildHtmlReport(summary));
  console.log(`\n[Q2 Report] JSON: ${path.join(RESULTS_DIR, 'results.json')}`);
  console.log(`[Q2 Report] HTML: ${path.join(RESULTS_DIR, 'index.html')}`);

  if (totalFailed > 0) {
    process.exitCode = 1;
  }
});
