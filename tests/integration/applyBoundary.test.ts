import { describe, expect, it, vi } from 'vitest';
import { OutcomeLogger } from '../../src/domain/outcomeLogger.ts';
import { FixtureAuditSourceAdapter } from '../../src/domain/sourceAdapter.ts';
import {
  applyTemplateImport,
  previewTemplateImport,
} from '../../src/domain/templateImport.ts';
import { SAMPLE_TEMPLATES } from '../../src/fixtures/auditFixtures.ts';

describe('Apply Boundary & Outcome Logging Integration', () => {
  const existingIds = new Set(['EVT-01000']);

  it('causes zero writes during preview and throws if apply is called without explicit confirmation', async () => {
    const adapter = new FixtureAuditSourceAdapter({ recordCount: 10 });
    const applySpy = vi.spyOn(adapter, 'applyConfirmedEvents');
    const logger = new OutcomeLogger();

    const preview = previewTemplateImport({
      content: SAMPLE_TEMPLATES.mixedCsv,
      format: 'csv',
      existingEventIds: existingIds,
    });

    expect(applySpy).not.toHaveBeenCalled();

    await expect(
      applyTemplateImport({
        preview,
        adapter,
        confirmed: false,
        logger,
      })
    ).rejects.toThrow(/explicit user confirmation/i);

    expect(applySpy).not.toHaveBeenCalled();
  });

  it('reconciles exact outcome counts and applies only valid rows on confirmation', async () => {
    const adapter = new FixtureAuditSourceAdapter({ recordCount: 10 });
    const applySpy = vi.spyOn(adapter, 'applyConfirmedEvents');
    const logger = new OutcomeLogger();

    const preview = previewTemplateImport({
      content: SAMPLE_TEMPLATES.mixedCsv,
      format: 'csv',
      existingEventIds: existingIds,
    });

    const { result, importedEvents } = await applyTemplateImport({
      preview,
      adapter,
      confirmed: true,
      logger,
    });

    expect(applySpy).toHaveBeenCalledTimes(1);
    expect(applySpy.mock.calls[0]![0]).toHaveLength(2);
    expect(importedEvents).toHaveLength(2);
    expect(result.status).toBe('partial');
    expect(result.totals).toEqual({
      total: 5,
      imported: 2,
      skipped: 0,
      duplicate: 1,
      conflict: 1,
      invalid: 1,
    });
    expect(
      result.totals.imported +
        result.totals.skipped +
        result.totals.duplicate +
        result.totals.conflict +
        result.totals.invalid
    ).toBe(result.totals.total);
  });

  it('recovers cleanly from endpoint/permission failure without mutating state or logging sensitive data', async () => {
    const adapter = new FixtureAuditSourceAdapter({
      recordCount: 10,
      simulateApplyFailure: {
        errorCode: 'PERMISSION_DENIED',
        errorMessage: 'Operator lacks write scope for simulated endpoint.',
      },
    });
    const logger = new OutcomeLogger();

    const preview = previewTemplateImport({
      content: SAMPLE_TEMPLATES.mixedCsv,
      format: 'csv',
      existingEventIds: existingIds,
    });

    const { result, importedEvents } = await applyTemplateImport({
      preview,
      adapter,
      confirmed: true,
      logger,
    });

    expect(importedEvents).toHaveLength(0);
    expect(result.status).toBe('failed');
    expect(result.diagnosticMessage).toContain('PERMISSION_DENIED');
    expect(result.totals.imported).toBe(0);
    expect(result.totals.skipped).toBe(2);
    expect(result.totals.duplicate).toBe(1);
    expect(result.totals.conflict).toBe(1);
    expect(result.totals.invalid).toBe(1);

    // Verify OWASP-safe logging strips sensitive metadata keys
    const entry = logger.record('INFO', 'IMPORT', 'Sanitization check', {
      runId: result.runId,
      before: { amount: 1234 },
      after: { amount: 5678 },
      secret: 'top-secret-token',
      amount: 9999,
    });
    expect(entry.metadata).toEqual({ runId: result.runId });
  });

  it('produces exact per-row outcome statuses, messages, and conflict references on success and failure', async () => {
    const okAdapter = new FixtureAuditSourceAdapter({ recordCount: 10 });
    const preview = previewTemplateImport({
      content: SAMPLE_TEMPLATES.mixedCsv,
      format: 'csv',
      existingEventIds: existingIds,
    });

    const okApply = await applyTemplateImport({
      preview,
      adapter: okAdapter,
      confirmed: true,
      logger: new OutcomeLogger(),
    });

    expect(okApply.result.outcomes.map((o) => o.status)).toEqual([
      'imported',
      'conflict',
      'duplicate',
      'invalid',
      'imported',
    ]);
    expect(okApply.result.outcomes[2]!.conflictReference).toBe(
      'Row 1 (EVT-91001)'
    );
    expect(okApply.result.outcomes[1]!.message).toBe(
      'Skipped: existing record conflict'
    );
    expect(okApply.result.outcomes[3]!.message).toBe(
      'Rejected: validation error'
    );

    const failAdapter = new FixtureAuditSourceAdapter({
      recordCount: 10,
      simulateApplyFailure: {
        errorCode: 'ENDPOINT_UNAVAILABLE',
        errorMessage: 'Simulated endpoint outage',
      },
    });
    const failApply = await applyTemplateImport({
      preview,
      adapter: failAdapter,
      confirmed: true,
      logger: new OutcomeLogger(),
    });

    const validRowNumbers = new Set(
      preview.rows.filter((r) => r.status === 'valid').map((r) => r.rowNumber)
    );
    for (const outcome of failApply.result.outcomes) {
      if (validRowNumbers.has(outcome.rowNumber)) {
        expect(outcome.status).toBe('skipped');
        expect(outcome.message).toBe(
          'Not applied: apply step halted due to endpoint/permission error'
        );
      }
    }
  });

  it('marks zero-valid-row mixed templates as partial and strips snake/kebab sensitive metadata keys', async () => {
    const adapter = new FixtureAuditSourceAdapter({ recordCount: 10 });
    const logger = new OutcomeLogger();
    const conflictOnlyCsv = [
      'eventId,occurredAt,actor,action,entityType,entityId,changedFields',
      'EVT-01000,2026-10-15T12:00:00Z,r.patel@finops.internal,UPDATE,PAYMENT,PAY-1000,settlementStatus',
    ].join('\n');

    const preview = previewTemplateImport({
      content: conflictOnlyCsv,
      format: 'csv',
      existingEventIds: existingIds,
    });
    expect(preview.validCount).toBe(0);

    const { result, importedEvents } = await applyTemplateImport({
      preview,
      adapter,
      confirmed: true,
      logger,
    });
    expect(importedEvents).toHaveLength(0);
    expect(result.status).toBe('partial');
    expect(result.totals.conflict).toBe(1);

    const safeEntry = logger.record('INFO', 'IMPORT', 'Normalized key check', {
      runId: result.runId,
      raw_payload: 'should-strip',
      bank_account: '12345',
      api_key: 'secret-key',
    });
    expect(safeEntry.metadata).toEqual({ runId: result.runId });
  });
});
