import { expect, test, type Download, type Locator } from '@playwright/test';

type UploadPayload = Extract<Parameters<Locator['setInputFiles']>[0], { name: string }>;

function makeMemoryFile(
  name: string,
  mimeType: string,
  text: string
): UploadPayload {
  const nodeBuffer = (
    globalThis as unknown as {
      Buffer: { from(input: string, encoding: string): UploadPayload['buffer'] };
    }
  ).Buffer;
  return {
    name,
    mimeType,
    buffer: nodeBuffer.from(text, 'utf-8'),
  };
}

async function readDownloadText(download: Download): Promise<string> {
  const stream = await download.createReadStream();
  const decoder = new TextDecoder();
  let text = '';
  for await (const chunk of stream as AsyncIterable<Uint8Array | string>) {
    text += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

test.describe('Project G491 Audit Trail E2E', () => {
  test('(a) loads 1,000 events newest-first and filters responsively across facets and keyword', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.getByTestId('audit-trail-table')).toBeVisible();
    await expect(page.getByTestId('matching-count')).toHaveText('1000');

    // Switch timezone and verify display badge updates
    await page.locator('#display-timezone').selectOption('Asia/Kolkata');
    await expect(page.getByTestId('ledger-status-strip')).toContainText(
      'TZ: Asia/Kolkata'
    );

    // Filter by entityType, action, and keyword
    await page.locator('#filter-entity-type').selectOption('INVOICE');
    await page.locator('#filter-action').selectOption('UPDATE');
    await page.locator('#filter-keyword').fill('INV-');

    const matchingText = await page.getByTestId('matching-count').textContent();
    const count = Number(matchingText);
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(1000);

    // Verify empty state on non-matching keyword
    await page.locator('#filter-keyword').fill('NON_EXISTENT_QUERY_9999');
    await expect(page.getByTestId('empty-audit-state')).toBeVisible();

    // Clear filters restores 1000
    await page.getByTestId('reset-filters-btn').click();
    await expect(page.getByTestId('matching-count')).toHaveText('1000');
    expect(consoleErrors).toEqual([]);
  });

  test('(b) exports selected allowlisted fields in CSV and JSON matching filtered view', async ({
    page,
  }) => {
    await page.goto('/');
    await page.locator('#filter-entity-type').selectOption('PAYMENT');
    const filteredCount = Number(
      await page.getByTestId('matching-count').textContent()
    );
    expect(filteredCount).toBeGreaterThan(0);

    await page.getByTestId('open-export-btn').click();
    await expect(page.getByTestId('export-drawer')).toBeVisible();
    await expect(page.getByTestId('export-row-count')).toContainText(
      `Filtered records to export: ${filteredCount}`
    );

    // Deselect sourceOccurredAt to verify selected-field projection
    await page.getByTestId('export-field-sourceOccurredAt').uncheck();
    const snippet = await page
      .getByTestId('export-preview-snippet')
      .textContent();
    expect(snippet).not.toContain('sourceOccurredAt');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('download-export-btn').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.csv$/);
    const csvText = await readDownloadText(download);
    const csvLines = csvText.trim().split('\r\n');
    expect(csvLines[0]).not.toContain('sourceOccurredAt');
    expect(csvLines[0]).toContain('eventId');
    expect(csvLines).toHaveLength(filteredCount + 1);
    await expect(page.getByTestId('export-success')).toContainText(
      `Exported ${filteredCount} rows (8 allowlisted columns)`
    );
  });

  test('(c) & (d) previews mixed template without premature writes, then skips duplicates/conflicts on confirm', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByTestId('matching-count')).toHaveText('1000');

    await page.getByTestId('open-import-btn').click();
    await expect(page.getByTestId('import-drawer')).toBeVisible();

    // Load mixed CSV sample and run read-only preview
    await page.getByTestId('sample-mixed-csv').click();
    await page.getByTestId('run-preview-btn').click();

    await expect(page.getByTestId('import-preview-panel')).toBeVisible();
    await expect(page.getByTestId('preview-total')).toHaveText('Total: 5');
    await expect(page.getByTestId('preview-valid')).toHaveText('Valid: 2');
    await expect(page.getByTestId('preview-duplicate')).toHaveText(
      'Duplicate: 1'
    );
    await expect(page.getByTestId('preview-conflict')).toHaveText(
      'Conflict (Skip): 1'
    );
    await expect(page.getByTestId('preview-invalid')).toHaveText('Invalid: 1');

    // Apply button must be disabled before explicit confirmation
    await expect(page.getByTestId('apply-import-btn')).toBeDisabled();
    // Ledger count must still be 1000 (zero premature writes)
    await expect(page.getByTestId('matching-count')).toHaveText('1000');

    // Confirm and apply
    await page.getByTestId('confirm-apply-checkbox').check();
    await expect(page.getByTestId('apply-import-btn')).toBeEnabled();
    await page.getByTestId('apply-import-btn').click();

    await expect(page.getByTestId('import-result-panel')).toBeVisible();
    await expect(page.getByTestId('result-status')).toHaveText(
      'Status: partial'
    );
    await expect(page.getByTestId('result-imported')).toHaveText('Imported: 2');
    await expect(page.getByTestId('result-duplicate')).toHaveText(
      'Duplicate: 1'
    );
    await expect(page.getByTestId('result-conflict')).toHaveText('Conflict: 1');
    await expect(page.getByTestId('result-invalid')).toHaveText('Invalid: 1');

    // Ledger now has 1002 events (only the 2 valid rows added) and apply button locks to prevent duplicate re-apply
    await expect(page.getByTestId('matching-count')).toHaveText('1002');
    await expect(page.getByTestId('apply-import-btn')).toBeDisabled();

    // Download outcome JSON log and verify totals + absence of sensitive keys
    const [outcomeDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('download-outcome-log-btn').click(),
    ]);
    const outcomeRaw = await readDownloadText(outcomeDownload);
    const outcomeJson = JSON.parse(outcomeRaw);
    expect(outcomeJson.totals.total).toBe(5);
    expect(outcomeRaw).not.toContain('"before"');
    expect(outcomeRaw).not.toContain('"after"');
    expect(outcomeRaw).not.toContain('"amount"');
  });

  test('(e) recovers cleanly from failed apply while preserving preview and audit trail', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByTestId('open-import-btn').click();

    await page.getByTestId('sample-valid-json').click();
    await page.getByTestId('run-preview-btn').click();
    await expect(page.getByTestId('preview-valid')).toHaveText('Valid: 2');

    await page.getByTestId('confirm-apply-checkbox').check();
    await page.getByTestId('simulate-failure-checkbox').check();
    await page.getByTestId('apply-import-btn').click();

    await expect(page.getByTestId('apply-failure-diagnostic')).toContainText(
      'PERMISSION_DENIED'
    );
    await expect(page.getByTestId('result-status')).toHaveText(
      'Status: failed'
    );
    await expect(page.getByTestId('result-imported')).toHaveText('Imported: 0');
    await expect(page.getByTestId('result-skipped')).toHaveText('Skipped: 2');

    // Preview details remain visible & audit trail count unchanged (1000)
    await expect(page.getByTestId('import-preview-panel')).toBeVisible();
    await expect(page.getByTestId('matching-count')).toHaveText('1000');
  });

  test('(f) JSON export matches filtered rows', async ({ page }) => {
    await page.goto('/');
    await page.locator('#filter-entity-type').selectOption('RECONCILIATION');
    const filteredCount = Number(
      await page.getByTestId('matching-count').textContent()
    );
    expect(filteredCount).toBeGreaterThan(0);

    await page.getByTestId('open-export-btn').click();
    await expect(page.getByTestId('export-drawer')).toBeVisible();
    await page.locator('input[name="export-format"][value="json"]').check();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('download-export-btn').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.json$/);
    const parsed = JSON.parse(await readDownloadText(download));

    expect(parsed.rowCount).toBe(filteredCount);
    expect(parsed.records).toHaveLength(filteredCount);
    expect(parsed.fields).toEqual([
      'eventId',
      'displayTimestamp',
      'displayTimezone',
      'sourceOccurredAt',
      'actor',
      'action',
      'entityType',
      'entityId',
      'changedFields',
    ]);
  });

  test('(g) supports modal Escape/backdrop close, drag-and-drop, file validation, and file picker', async ({
    page,
  }) => {
    await page.goto('/');

    // Export modal Escape & backdrop close
    await page.getByTestId('open-export-btn').click();
    await expect(page.getByTestId('export-drawer')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('export-drawer')).toBeHidden();

    // Import modal backdrop close
    await page.getByTestId('open-import-btn').click();
    await expect(page.getByTestId('import-drawer')).toBeVisible();
    await page.getByTestId('import-drawer').click({ position: { x: 8, y: 8 } });
    await expect(page.getByTestId('import-drawer')).toBeHidden();

    // Re-open Import modal and test invalid file rejection + valid file picker + remove
    await page.getByTestId('open-import-btn').click();
    await page
      .getByTestId('import-file-input')
      .setInputFiles(makeMemoryFile('notes.txt', 'text/plain', 'not a template'));
    await expect(page.getByTestId('import-file-error')).toContainText(
      'Unsupported file'
    );

    const validCsv = [
      'eventId,occurredAt,actor,action,entityType,entityId,changedFields',
      'EVT-99001,2026-10-16T14:00:00Z,a.sharma@finops.internal,CREATE,INVOICE,INV-9901,status',
    ].join('\n');
    await page
      .getByTestId('import-file-input')
      .setInputFiles(makeMemoryFile('audit-upload.csv', 'text/csv', validCsv));
    await expect(page.getByTestId('selected-file-info')).toContainText(
      'audit-upload.csv'
    );
    await page.getByTestId('run-preview-btn').click();
    await expect(page.getByTestId('preview-valid')).toHaveText('Valid: 1');

    await page.getByTestId('remove-file-btn').click();
    await expect(page.getByTestId('selected-file-info')).toBeHidden();

    // Test drag-and-drop onto dropzone via DataTransfer
    await page.evaluate(() => {
      const dropzone = document.querySelector('[data-testid="import-dropzone"]');
      if (!dropzone) throw new Error('Dropzone not found');
      const jsonContent = JSON.stringify({
        schemaVersion: '1.0',
        declaredFields: [
          'eventId',
          'occurredAt',
          'actor',
          'action',
          'entityType',
          'entityId',
          'changedFields',
        ],
        records: [
          {
            eventId: 'EVT-99002',
            occurredAt: '2026-10-16T15:00:00Z',
            actor: 'm.chen@finops.internal',
            action: 'APPROVE',
            entityType: 'PAYMENT',
            entityId: 'PAY-9902',
            changedFields: ['approvalState'],
          },
        ],
      });
      const file = new File([jsonContent], 'dropped.json', {
        type: 'application/json',
      });
      const dt = new DataTransfer();
      dt.items.add(file);
      dropzone.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: dt }));
    });

    await expect(page.getByTestId('selected-file-info')).toContainText(
      'dropped.json'
    );
    await page.getByTestId('run-preview-btn').click();
    await expect(page.getByTestId('preview-valid')).toHaveText('Valid: 1');
  });

  test('(h) maintains clean responsive layout across desktop, tablet, and mobile without page overflow', async ({
    page,
  }) => {
    const viewports = [
      { width: 1440, height: 900 },
      { width: 1024, height: 768 },
      { width: 390, height: 844 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto('/');
      await expect(page.getByTestId('audit-trail-table')).toBeVisible();

      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(hasOverflow).toBe(false);
    }

    // Mobile filter collapse/expand & active count badge
    await expect(page.getByTestId('mobile-filters-toggle')).toBeVisible();
    await expect(page.locator('#filter-entity-type')).toBeHidden();
    await page.getByTestId('mobile-filters-toggle').click();
    await expect(page.locator('#filter-entity-type')).toBeVisible();
    await page.locator('#filter-entity-type').selectOption('INVOICE');
    await expect(page.getByTestId('mobile-filters-toggle')).toContainText('1');
  });
});
