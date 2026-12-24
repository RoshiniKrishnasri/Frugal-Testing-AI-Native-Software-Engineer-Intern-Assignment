import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { findHandleByRoleInOpenShadows, probeShadowHostBoundary } from '../helpers/jsShadowLocators.js';

const SCREENSHOT_DIR = path.resolve('test-results/screenshots');

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

test.describe('Q3 Nested Open Shadow DOM & Volatile CSS Resilience', () => {
  test('navigates 3-level nested open Shadow DOM using Playwright role/label locators despite volatile CSS regeneration', async ({
    page
  }) => {
    await page.goto('/');

    // Verify nested open shadow boundaries exist at all 3 levels.
    const level1 = await probeShadowHostBoundary(page, '#open-shell');
    expect(level1.hasOpenShadowRoot).toBe(true);

    // Capture volatile CSS class names at Epoch 1 before regeneration.
    const beforeClasses = await page.evaluate(() => window.Q3ShadowLab.getVolatileClassSnapshot());
    const oldActionCardBtnClass = beforeClasses['open-action-card'].classes.btnAuth;
    expect(oldActionCardBtnClass).toMatch(/^dyn-btnAuth-e1-/);

    // Confirm naive class selector matches in Epoch 1, then trigger dynamic CSS regeneration (Epoch 2).
    await expect(page.locator(`.${oldActionCardBtnClass}`)).toHaveCount(4);
    await page.getByRole('button', { name: 'Regenerate Dynamic CSS Classes' }).click();
    await expect(page.getByTestId('css-epoch-badge')).toHaveText('CSS Epoch: 2');

    // Proof of fragility: the old volatile CSS class selector now finds 0 elements.
    await expect(page.locator(`.${oldActionCardBtnClass}`)).toHaveCount(0);

    // Proof of resilience: Playwright accessibility locators seamlessly pierce 3 open shadow levels.
    const searchInput = page.getByLabel('Search Synthetic Records');
    const tierSelect = page.getByLabel('Risk Tier Filter');
    const applyBtn = page.getByRole('button', { name: 'Apply Filters' });

    await searchInput.fill('Shadow');
    await tierSelect.selectOption('high');
    await applyBtn.click();

    await expect(page.getByRole('listitem')).toHaveCount(1);
    await expect(page.getByRole('listitem')).toContainText('REC-103');

    // Regenerate CSS classes mid-flow again (Epoch 3) and interact with Level 3 button via accessible name.
    await page.getByRole('button', { name: 'Regenerate Dynamic CSS Classes' }).click();
    await expect(page.getByTestId('css-epoch-badge')).toHaveText('CSS Epoch: 3');

    const authBtn = page.getByRole('button', { name: 'Authorize REC-103' });
    await authBtn.click();
    await expect(authBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('status', { name: 'Action Card Status' })).toHaveText('Authorized REC-103');

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-open-shadow-filtered-authorized.png'), fullPage: true });
  });

  test('verifies nested open Shadow DOM structure via Playwright ariaSnapshot and ariaSnapshotJSON APIs', async ({
    page
  }) => {
    await page.goto('/');

    const openWorkspace = page.getByRole('region', { name: 'Open Shadow Workspace' });
    await expect(openWorkspace).toBeVisible();

    const yamlSnapshot = await openWorkspace.ariaSnapshot();
    expect(yamlSnapshot).toContain('region "Record Filter Panel"');
    expect(yamlSnapshot).toContain('searchbox "Search Synthetic Records"');
    expect(yamlSnapshot).toContain('combobox "Risk Tier Filter"');
    expect(yamlSnapshot).toContain('region "Synthetic Audit Records"');
    expect(yamlSnapshot).toContain('button "Authorize REC-101"');

    // Declarative ARIA tree assertion via Playwright's supported toMatchAriaSnapshot API.
    await expect(openWorkspace).toMatchAriaSnapshot(`
      - region "Open Shadow Workspace":
        - strong: "Level 1: <open-workspace-shell>"
        - text: open shadowRoot (3 levels)
        - region "Record Filter Panel":
          - text: "Level 2: <open-filter-panel> (open shadowRoot)"
          - searchbox "Search Synthetic Records"
          - combobox "Risk Tier Filter":
            - option "All Tiers" [selected]
            - option "High Risk"
            - option "Medium Risk"
            - option "Low Risk"
          - button "Apply Filters"
          - region "Synthetic Audit Records":
            - text: "Level 3: <open-action-card> (open shadowRoot) 4 visible"
            - list "Filtered Records List":
              - listitem /REC-101/:
                - button "Authorize REC-101"
                - button "Flag REC-101"
              - listitem /REC-102/:
                - button "Authorize REC-102"
                - button "Flag REC-102"
              - listitem /REC-103/:
                - button "Authorize REC-103"
                - button "Flag REC-103"
              - listitem /REC-104/:
                - button "Authorize REC-104"
                - button "Flag REC-104"
            - status "Action Card Status": /Filter applied/
    `);

    const jsonNodes = await openWorkspace.ariaSnapshotJSON({ boxes: true });
    expect(Array.isArray(jsonNodes)).toBe(true);
    expect(jsonNodes[0].role).toBe('region');
    expect(jsonNodes[0].name).toBe('Open Shadow Workspace');
    expect(jsonNodes[0].box?.width).toBeGreaterThan(200);
  });

  test('executes custom JS recursive Shadow DOM pathfinder locator across 3 open levels', async ({ page }) => {
    await page.goto('/');

    const diagnostics = await page.evaluate(() => window.Q3ShadowLab.inspectShadowDomTree());
    expect(diagnostics.openShadowCount).toBe(3);

    const jsHandle = await findHandleByRoleInOpenShadows(page, {
      role: 'button',
      name: 'Flag REC-102'
    });
    expect(jsHandle).not.toBeNull();
    await jsHandle.click();
    await jsHandle.dispose();

    await expect(page.getByRole('status', { name: 'Action Card Status' })).toHaveText('Flagged REC-102');
  });
});
