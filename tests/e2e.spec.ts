import { expect, test, type Page } from '@playwright/test';

function trackRuntimeErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(`Console error: ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    errors.push(`Page error: ${err.message}`);
  });
  return errors;
}

async function getSidebarIconCenters(page: Page) {
  return page.locator('aside.app-sidebar .sidebar-icon-slot').evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return {
        cx: rect.left + rect.width / 2,
        cy: rect.top + rect.height / 2,
      };
    }),
  );
}

test.describe('FinOps Audit Trail Visualization — End-to-End Suite', () => {
  test('1: enforces Warm Cream / Forest Green / Muted Orange palette, purposeful sidebar without FL mark, and self-explanatory Overview', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // 1. Warm Cream (#F4F0E6), Forest Green (#244B3C), Warm White (#FFFEFA), zero FL mark
    const sidebar = page.locator('aside.app-sidebar');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(244, 240, 230)');
    await expect(sidebar).toHaveCSS('background-color', 'rgb(36, 75, 60)');
    await expect(page.locator('.sidebar-brand-mark')).toHaveCount(0);

    // 2. All 6 sidebar destinations visible and accessible
    const navButtons = [
      'Overview',
      'Audit Trail',
      'Starred Events',
      'Users & Activity',
      'Import Center',
      'Export Center',
    ];
    for (const label of navButtons) {
      await expect(sidebar.getByRole('button', { name: new RegExp(label) })).toBeVisible();
    }
    await expect(sidebar.getByRole('button', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    // 3. Self-explanatory Overview
    await expect(page.getByRole('heading', { level: 1, name: 'Audit Overview' })).toBeVisible();
    await expect(page.locator('.editorial-page-subtitle')).toContainText(
      'A chronological view of changes, approvals and activity across finance operations.',
    );
    await expect(page.locator('.overview-kpi-grid .metric-value').first()).toHaveText('250');
    await expect(page.locator('.overview-kpi-grid .kpi-card-btn')).toHaveCount(3);
    await expect(page.locator('.trend-bar-btn')).toHaveCount(7);
    await expect(page.locator('.user-bar-row')).toHaveCount(9);
    await expect(page.locator('.record-type-row')).toHaveCount(7);
    await expect(page.locator('.overview-insight-bar')).toContainText('Latest Event:');

    // Action Breakdown includes prominent All Events tile that resets action filter
    const allEventsTile = page.locator('button.action-tile-all');
    await expect(allEventsTile).toBeVisible();
    await expect(allEventsTile).toHaveAttribute('aria-pressed', 'true');
    const approvedTile = page.locator('button.action-tile-btn[data-action="Approved"]');
    await approvedTile.click();
    await expect(approvedTile).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.overview-active-bar')).toContainText('Action: Approved');
    await allEventsTile.click();
    await expect(allEventsTile).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.overview-active-bar')).toHaveCount(0);

    // Record Type filter toggle inside Overview
    const invoiceRow = page.locator('button.record-type-row', { hasText: 'Invoice' });
    await invoiceRow.click();
    await expect(invoiceRow).toHaveAttribute('aria-pressed', 'true');
    await invoiceRow.click();
    await expect(invoiceRow).toHaveAttribute('aria-pressed', 'false');

    // Trend day toggle inside Overview
    const firstTrendBar = page.locator('.trend-bar-btn').first();
    await firstTrendBar.click();
    await expect(firstTrendBar).toHaveAttribute('aria-pressed', 'true');
    await firstTrendBar.click();
    await expect(firstTrendBar).toHaveAttribute('aria-pressed', 'false');

    // 4. Sidebar icon alignment, hover-to-expand, pin, and keyboard focus
    await expect.poll(async () => (await sidebar.boundingBox())?.width ?? 0).toBeGreaterThan(240);
    const expandedCenters = await getSidebarIconCenters(page);
    expect(expandedCenters.length).toBe(7);

    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect.poll(async () => (await sidebar.boundingBox())?.width ?? 999).toBeLessThan(80);
    await page.waitForTimeout(260);

    const collapsedCenters = await getSidebarIconCenters(page);
    for (let i = 0; i < expandedCenters.length; i++) {
      expect(Math.abs(collapsedCenters[i].cx - 36)).toBeLessThanOrEqual(1.5);
      expect(Math.abs(collapsedCenters[i].cx - expandedCenters[i].cx)).toBeLessThanOrEqual(1.5);
      expect(Math.abs(collapsedCenters[i].cy - expandedCenters[i].cy)).toBeLessThanOrEqual(1.5);
    }

    await page.mouse.move(36, 120);
    await expect.poll(async () => (await sidebar.boundingBox())?.width ?? 0).toBeGreaterThan(240);
    await page.mouse.move(640, 320);
    await expect.poll(async () => (await sidebar.boundingBox())?.width ?? 999).toBeLessThan(80);

    await page.getByRole('button', { name: 'Open Audit Trail' }).focus();
    await page.getByRole('button', { name: 'Overview' }).focus();
    await expect.poll(async () => (await sidebar.boundingBox())?.width ?? 0).toBeGreaterThan(240);
    await page.getByRole('button', { name: 'Pin sidebar' }).click();

    // 5. Clicking a user in Overview filters Audit Trail & navigates cleanly
    await page.locator('button.user-bar-row', { hasText: 'Maya Patel' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Audit Trail' })).toBeVisible();
    await expect(page.locator('.filter-status-line')).toContainText('Showing 42 of 250 events');
    await expect(page.locator('.filter-chip-btn', { hasText: 'Maya Patel' })).toBeVisible();
    await page.getByRole('button', { name: 'Clear All' }).click();
    await expect(page.locator('.filter-status-line')).toContainText('Showing 250 of 250 events');

    expect(errors).toEqual([]);
  });

  test('2: progressive filter panel with removable chips + explicit Selection Mode, bulk export, removal, and session Undo', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Open Audit Trail' }).click();

    // Hidden-by-default filter panel & hidden checkboxes in normal mode
    await expect(page.locator('#audit-filters-panel')).toHaveCount(0);
    await expect(page.locator('article.event-entry input[type="checkbox"]')).toHaveCount(0);
    await expect(page.locator('.bulk-action-bar')).toHaveCount(0);

    // Clicking an event row in normal mode expands details directly
    const entry133 = page.locator('article.event-entry', {
      has: page.locator('button[aria-label="Star event EVT-2026-0133"]'),
    });
    await entry133.locator('.event-entry-main').click();
    await expect(page.locator('#event-details-EVT-2026-0133')).toBeVisible();
    await expect(page.locator('#event-details-EVT-2026-0133')).toContainText(
      '2026-12-07T09:58:26+01:00',
    );
    await entry133.locator('.event-entry-main').click();
    await expect(page.locator('#event-details-EVT-2026-0133')).toHaveCount(0);

    // Filter button opens panel, updates count badge & removable chips
    await page.getByRole('button', { name: /^Filter/ }).click();
    await expect(page.locator('#audit-filters-panel')).toBeVisible();
    await page.getByLabel('User', { exact: true }).selectOption('Maya Patel');
    await page.getByLabel('Action', { exact: true }).selectOption('Approved');
    await expect(page.locator('button.filter-toggle-btn .btn-count-badge')).toHaveText('2');
    await expect(page.locator('.filter-chip-btn')).toHaveCount(2);

    // Remove Action chip while preserving User chip
    await page.getByRole('button', { name: 'Remove Action: Approved filter' }).click();
    await expect(page.locator('.filter-chip-btn')).toHaveCount(1);
    await expect(page.locator('.filter-status-line')).toContainText('Showing 42 of 250 events');

    // Clear All
    await page.getByRole('button', { name: 'Clear All' }).first().click();
    await expect(page.locator('.filter-status-line')).toContainText('Showing 250 of 250 events');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('#audit-filters-panel')).toHaveCount(0);

    // Enter explicit Selection Mode -> checkboxes & Bulk Action Bar appear
    await page.getByRole('button', { name: 'Select Records' }).click();
    const bulkBar = page.getByRole('region', { name: 'Bulk actions for selected records' });
    await expect(bulkBar).toBeVisible();
    await expect(page.locator('article.event-entry input[type="checkbox"]').first()).toBeVisible();

    await bulkBar.getByLabel('Select all visible records').check();
    await expect(bulkBar).toContainText('250 records selected');
    await bulkBar.getByRole('button', { name: 'Clear Selection' }).click();
    await expect(bulkBar).toContainText('Selection mode active');

    // Select 2 records and verify bulk export + removal + Undo + Exit Selection
    await page.getByLabel('Select event EVT-2026-0133').check();
    await page.getByLabel('Select event EVT-2026-0175').check();
    await expect(bulkBar).toContainText('2 records selected');

    await bulkBar.getByRole('button', { name: 'Export Selected' }).click();
    const exportDialog = page.getByRole('dialog', { name: 'Export Selected Records' });
    await expect(exportDialog).toContainText('2 selected of 250');
    await exportDialog.getByRole('radio', { name: /JSON/ }).click();
    await exportDialog.getByRole('button', { name: 'Preview Output' }).click();
    const parsedPreview = JSON.parse(
      await exportDialog.locator('.export-preview-code').innerText(),
    ) as { recordCount: number; records: Array<{ id: string }> };
    expect(parsedPreview.recordCount).toBe(2);
    expect(parsedPreview.records.map((r) => r.id).sort()).toEqual([
      'EVT-2026-0133',
      'EVT-2026-0175',
    ]);
    await exportDialog.getByRole('button', { name: 'Close' }).click();

    // Remove Selected + Undo
    await bulkBar.getByRole('button', { name: 'Remove Selected' }).click();
    const removeDialog = page.getByRole('dialog', { name: 'Remove Selected Records' });
    await removeDialog.getByRole('button', { name: 'Remove 2 Records' }).click();
    await expect(page.locator('.filter-status-line')).toContainText('Showing 248 of 248 events');
    await expect(bulkBar).toHaveCount(0);

    const toast = page.locator('.session-toast');
    await expect(toast).toContainText('Removed 2 records from the local working session.');
    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('.filter-status-line')).toContainText('Showing 250 of 250 events');

    // Enter & explicitly Exit Selection
    await page.getByRole('button', { name: 'Select Records' }).click();
    await expect(bulkBar).toBeVisible();
    await bulkBar.getByRole('button', { name: 'Exit Selection' }).click();
    await expect(bulkBar).toHaveCount(0);
    await expect(page.locator('article.event-entry input[type="checkbox"]')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('3: supports Starred Events destination + Users & Activity directory workflow', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const sidebar = page.locator('aside.app-sidebar');
    await expect(sidebar.locator('.sidebar-footer-card')).toContainText('Users');
    await expect(sidebar).not.toContainText('Active Actors');
    await sidebar.getByRole('button', { name: 'Audit Trail' }).click();

    // Star 2 events (button + context menu), verify persistence & Starred Events view
    await page.getByRole('button', { name: 'Star event EVT-2026-0133' }).click();
    await page
      .locator('article.event-entry:has(button[aria-label="Star event EVT-2026-0175"])')
      .click({ button: 'right' });
    await expect(page.getByRole('menu')).toBeVisible();
    await page.getByRole('menuitem', { name: /Star event/ }).click();

    await page.reload();
    await sidebar.getByRole('button', { name: /Starred Events/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Starred Events' })).toBeVisible();
    await expect(page.locator('article.event-entry')).toHaveCount(2);
    await expect(
      sidebar.getByRole('button', { name: /Export Center/ }).locator('.sidebar-nav-badge'),
    ).toHaveText('2');

    await page.getByRole('button', { name: 'Unstar event EVT-2026-0133' }).click();
    await page.getByRole('button', { name: 'Unstar event EVT-2026-0175' }).click();
    await expect(page.locator('.empty-state')).toContainText('No starred events yet');

    // Navigate to Users & Activity destination
    await sidebar.getByRole('button', { name: /Users & Activity/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Users & Activity' })).toBeVisible();
    await expect(page.locator('.header-status-pill')).toHaveText('9 active users');
    await expect(page.locator('.demo-identity-notice')).toContainText(
      'fictional synthetic finance operations users',
    );
    await expect(page.locator('.user-directory-card')).toHaveCount(9);

    await page.getByLabel('Filter by department').selectOption('Treasury');
    await expect(page.locator('.user-directory-card')).toHaveCount(2);
    await page
      .locator('.user-directory-card', { hasText: 'Daniel Brooks' })
      .getByRole('button', { name: 'Filter Audit Trail' })
      .click();

    await expect(page.getByRole('heading', { level: 1, name: 'Audit Trail' })).toBeVisible();
    await expect(page.locator('.filter-status-line')).toContainText('Showing 38 of 250 events');

    expect(errors).toEqual([]);
  });

  test('4: handles valid/mixed CSV and JSON imports + filtered CSV/JSON exports', async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const sidebar = page.locator('aside.app-sidebar');

    // Import mixed.csv -> verify read-only preview then apply 3 eligible records
    await sidebar.getByRole('button', { name: 'Import Center' }).click();
    const importDialog = page.getByRole('dialog', { name: 'Import Center' });
    await expect(importDialog).toBeVisible();

    await importDialog.locator('input[type="file"]').setInputFiles('public/data/mixed.csv');
    await expect(importDialog.locator('.outcome-stat-value')).toHaveText(['3', '7', '1', '2', '4']);
    await importDialog.getByRole('button', { name: /Continue to Confirm/ }).click();
    await importDialog.locator('#import-confirm-checkbox').check();
    await importDialog.getByRole('button', { name: 'Simulated Apply' }).click();
    await expect(importDialog).toContainText('3 records added');
    await importDialog.getByRole('button', { name: 'Done' }).click();

    await sidebar.getByRole('button', { name: 'Audit Trail' }).click();
    await expect(page.locator('.filter-status-line')).toContainText('Showing 253 of 253 events');

    // Import valid.json
    await sidebar.getByRole('button', { name: 'Import Center' }).click();
    await importDialog.locator('input[type="file"]').setInputFiles('public/data/valid.json');
    await importDialog.getByRole('button', { name: /Continue to Confirm/ }).click();
    await importDialog.locator('#import-confirm-checkbox').check();
    await importDialog.getByRole('button', { name: 'Simulated Apply' }).click();
    await importDialog.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('.filter-status-line')).toContainText('Showing 259 of 259 events');

    // Verify imported generic User A–User D identities appear cleanly in Users & Activity
    await sidebar.getByRole('button', { name: /Users & Activity/ }).click();
    await expect(page.locator('.user-directory-card')).toHaveCount(13);
    for (const demoUser of ['User A', 'User B', 'User C', 'User D']) {
      await expect(page.locator('.users-directory-grid')).toContainText(demoUser);
    }
    await sidebar.getByRole('button', { name: 'Audit Trail' }).click();

    // Export CSV & JSON of filtered view
    await sidebar.getByRole('button', { name: /Export Center/ }).click();
    const exportDialog = page.getByRole('dialog', { name: 'Export Center' });
    await expect(exportDialog).toBeVisible();
    await exportDialog.getByRole('radio', { name: /JSON/ }).click();
    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      exportDialog.getByRole('button', { name: 'Download JSON' }).click(),
    ]);
    expect(jsonDownload.suggestedFilename()).toMatch(
      /^finance-ops-audit-trail-\d{4}-\d{2}-\d{2}\.json$/,
    );

    await exportDialog.getByRole('radio', { name: /CSV/ }).click();
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      exportDialog.getByRole('button', { name: 'Download CSV' }).click(),
    ]);
    expect(csvDownload.suggestedFilename()).toMatch(
      /^finance-ops-audit-trail-\d{4}-\d{2}-\d{2}\.csv$/,
    );
    await exportDialog.getByRole('button', { name: 'Close' }).click();

    expect(errors).toEqual([]);
  });

  test('5: stays responsive at 375x812 with touch press-and-hold selection and scroll-safe cancellation', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      hasTouch: true,
    });
    const page = await context.newPage();
    const errors = trackRuntimeErrors(page);
    await page.goto('/');

    // Zero horizontal overflow on Overview
    const overviewOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overviewOverflow).toBe(false);

    await page.getByRole('button', { name: 'Open Audit Trail' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Audit Trail' })).toBeVisible();

    const auditOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(auditOverflow).toBe(false);

    // Move beyond 10px during touch hold -> must NOT enter selection mode (prevents scroll activation)
    const secondCard = page.locator('article.event-entry').nth(1);
    const box2 = await secondCard.boundingBox();
    expect(box2).not.toBeNull();
    if (box2) {
      await page.evaluate(
        ({ x, y }) => {
          const target = document.querySelectorAll('article.event-entry')[1];
          target?.dispatchEvent(
            new PointerEvent('pointerdown', {
              bubbles: true,
              pointerType: 'touch',
              clientX: x + 40,
              clientY: y + 20,
            }),
          );
          target?.dispatchEvent(
            new PointerEvent('pointermove', {
              bubbles: true,
              pointerType: 'touch',
              clientX: x + 40,
              clientY: y + 48,
            }),
          );
        },
        { x: box2.x, y: box2.y },
      );
      await page.waitForTimeout(560);
      await expect(page.locator('.bulk-action-bar')).toHaveCount(0);
    }

    // Press-and-hold without movement -> enters selection mode and selects the event
    const firstCard = page.locator('article.event-entry').first();
    const box1 = await firstCard.boundingBox();
    expect(box1).not.toBeNull();
    if (box1) {
      await page.evaluate(
        ({ x, y }) => {
          const target = document.querySelector('article.event-entry');
          target?.dispatchEvent(
            new PointerEvent('pointerdown', {
              bubbles: true,
              pointerType: 'touch',
              clientX: x + 40,
              clientY: y + 20,
            }),
          );
        },
        { x: box1.x, y: box1.y },
      );
      await page.waitForTimeout(560);
      await page.evaluate(() => {
        const target = document.querySelector('article.event-entry');
        target?.dispatchEvent(
          new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' }),
        );
      });
    }

    const bulkBar = page.getByRole('region', { name: 'Bulk actions for selected records' });
    await expect(bulkBar).toBeVisible();
    await expect(bulkBar).toContainText('1 record selected');
    await bulkBar.getByRole('button', { name: 'Exit Selection' }).click();

    await context.close();
    expect(errors).toEqual([]);
  });
});
