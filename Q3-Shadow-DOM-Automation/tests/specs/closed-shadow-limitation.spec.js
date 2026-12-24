import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { probeShadowHostBoundary } from '../helpers/jsShadowLocators.js';

const SCREENSHOT_DIR = path.resolve('test-results/screenshots');

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

test.describe('Q3 Closed Shadow DOM Limitations & Accessibility Tree Refactoring', () => {
  test('demonstrates truthfully that unrefactored closed Shadow DOM blocks JS traversal and Playwright DOM piercing', async ({
    page
  }) => {
    await page.goto('/');

    // 1. Empirical JS boundary check: host.shadowRoot is strictly null.
    const sealedProbe = await probeShadowHostBoundary(page, '#sealed-vault');
    expect(sealedProbe.exists).toBe(true);
    expect(sealedProbe.hasOpenShadowRoot).toBe(false);
    expect(sealedProbe.shadowRootValue).toBeNull();
    expect(sealedProbe.reachableShadowChildCount).toBe(0);

    // 2. Recursive JS pathfinder explicitly stops at closed shadow hosts.
    const diagnostics = await page.evaluate(() => window.Q3ShadowLab.inspectShadowDomTree());
    expect(diagnostics.closedBoundaryCount).toBe(2);
    const closedTags = diagnostics.closedBoundaries.map((b) => b.host);
    expect(closedTags).toContain('sealed-closed-vault');
    expect(closedTags).toContain('refactored-closed-widget');

    // 3. Playwright standard DOM, CSS piercing, and getByRole/ariaSnapshot locators CANNOT pierce
    //    inside the unrefactored sealed closed shadow root (#sealed-vault).
    await expect(page.locator('#sealed-unlock-btn')).toHaveCount(0);
    await expect(page.locator('sealed-closed-vault >> #sealed-unlock-btn')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Unlock Sealed Vault' })).toHaveCount(0);
    await expect(page.getByLabel('Sealed Vault Passcode')).toHaveCount(0);

    // Even Playwright's ariaSnapshot on the sealed host sees only host shell, not internal closed nodes.
    const sealedAria = await page.locator('#sealed-vault').ariaSnapshot();
    expect(sealedAria).not.toContain('Unlock Sealed Vault');
    expect(sealedAria).not.toContain('Sealed Vault Passcode');
  });

  test('automates accessibility-refactored closed Shadow DOM component while keeping shadowRoot sealed', async ({
    page
  }) => {
    await page.goto('/');

    // 1. Confirm shadowRoot remains strictly closed (null) — encapsulation is NOT weakened.
    const refactoredProbe = await probeShadowHostBoundary(page, '#refactored-widget');
    expect(refactoredProbe.exists).toBe(true);
    expect(refactoredProbe.hasOpenShadowRoot).toBe(false);
    expect(refactoredProbe.shadowRootValue).toBeNull();
    expect(refactoredProbe.slottedLightChildCount).toBeGreaterThanOrEqual(2);

    // 2. Verify Playwright supported accessibility APIs work via reflected host role + accessible <slot> projection.
    const region = page.getByRole('region', { name: 'Refactored Key Rotation Control' });
    await expect(region).toBeVisible();

    await expect(region).toMatchAriaSnapshot(`
      - region "Refactored Key Rotation Control":
        - text: Key Rotation Reason
        - textbox "Key Rotation Reason"
        - button "Rotate Vault Key"
        - status: "Vault Key Status: Ready (Generation 0)"
    `);

    // 3. Regenerate volatile CSS classes before interacting to prove zero CSS coupling.
    await page.getByRole('button', { name: 'Regenerate Dynamic CSS Classes' }).click();

    await page.getByLabel('Key Rotation Reason').fill('Automated audit compliance');
    await page.getByRole('button', { name: 'Rotate Vault Key' }).click();

    await expect(page.locator('#refactored-status')).toHaveText(
      'Vault Key Status: Rotated (Generation 1 — Automated audit compliance)'
    );
    await expect(region).toHaveAttribute('data-generation', '1');

    // 4. Verify delegatesFocus: true supports keyboard focus entry without DOM piercing.
    await page.evaluate(() => {
      document.getElementById('refactored-widget').focus();
    });
    const activeId = await page.evaluate(() => document.activeElement?.id);
    expect(['refactored-widget', 'rotation-reason-input', 'rotate-key-btn']).toContain(activeId);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-closed-limitation-and-refactored.png'), fullPage: true });
  });
});
