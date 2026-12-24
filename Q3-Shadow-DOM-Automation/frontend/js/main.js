import './components/openWorkspaceShell.js';
import './components/sealedClosedVault.js';
import './components/refactoredClosedWidget.js';
import { bumpCssEpoch, getVolatileClassSnapshot } from './volatileCss.js';
import { inspectShadowDomTree } from './shadowPathfinder.js';

const epochBadge = document.getElementById('css-epoch-badge');
const regenBtn = document.getElementById('regen-classes-btn');
const runPathfinderBtn = document.getElementById('run-pathfinder-btn');
const pathfinderOut = document.getElementById('pathfinder-output');
const volatileOut = document.getElementById('volatile-class-output');
const blockedBadge = document.getElementById('blocked-count-badge');

function refreshDiagnostics() {
  const report = inspectShadowDomTree(document.body);
  pathfinderOut.textContent = JSON.stringify(report, null, 2);
  volatileOut.textContent = JSON.stringify(getVolatileClassSnapshot(), null, 2);
  blockedBadge.textContent = `Blocked Closed Boundaries: ${report.closedBoundaryCount}`;
}

regenBtn.addEventListener('click', () => {
  const nextEpoch = bumpCssEpoch();
  epochBadge.textContent = `CSS Epoch: ${nextEpoch}`;

  document.getElementById('open-shell')?.regenerateClasses();
  document.getElementById('sealed-vault')?.regenerateClasses();
  document.getElementById('refactored-widget')?.regenerateClasses();

  refreshDiagnostics();
});

runPathfinderBtn.addEventListener('click', () => {
  refreshDiagnostics();
});

document.addEventListener('record-action', () => {
  refreshDiagnostics();
});

// Expose diagnostics helper for Playwright JS locator strategy verification
window.Q3ShadowLab = {
  inspectShadowDomTree: () => inspectShadowDomTree(document.body),
  getVolatileClassSnapshot: () => getVolatileClassSnapshot(),
  refreshDiagnostics
};

refreshDiagnostics();
