import { describe, expect, it } from 'vitest';
import {
  parseCsvContent,
  previewTemplateImport,
} from '../../src/domain/templateImport.ts';
import { SAMPLE_TEMPLATES } from '../../src/fixtures/auditFixtures.ts';

describe('Template Import Validation & Duplicate/Conflict Detection', () => {
  const existingIds = new Set(['EVT-01000', 'EVT-00999']);

  it('parses RFC 4180 CSV with quoted commas and escaped quotes', () => {
    const csv = [
      'eventId,note',
      'EVT-1,"Hello, ""World"""',
    ].join('\n');
    const parsed = parseCsvContent(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows[0]).toEqual({
      eventId: 'EVT-1',
      note: 'Hello, "World"',
    });
  });

  it('rejects malformed JSON and unsupported schemaVersion before row processing', () => {
    const malformed = previewTemplateImport({
      content: SAMPLE_TEMPLATES.malformedJson,
      format: 'json',
      existingEventIds: existingIds,
    });
    expect(malformed.isTemplateValid).toBe(false);
    expect(malformed.templateErrors[0]).toContain('Malformed JSON');

    const unsupported = previewTemplateImport({
      content: SAMPLE_TEMPLATES.unsupportedVersionJson,
      format: 'json',
      existingEventIds: existingIds,
    });
    expect(unsupported.isTemplateValid).toBe(false);
    expect(unsupported.templateErrors[0]).toContain('Unsupported schemaVersion');
  });

  it('flags valid, invalid, intra-file duplicate, and existing-record conflict rows in mixed CSV', () => {
    const preview = previewTemplateImport({
      content: SAMPLE_TEMPLATES.mixedCsv,
      format: 'csv',
      existingEventIds: existingIds,
      displayTimezone: 'UTC',
    });

    expect(preview.isTemplateValid).toBe(true);
    expect(preview.totalRows).toBe(5);
    expect(preview.validCount).toBe(2);
    expect(preview.conflictCount).toBe(1);
    expect(preview.duplicateCount).toBe(1);
    expect(preview.invalidCount).toBe(1);

    expect(preview.rows[0]!.status).toBe('valid');
    expect(preview.rows[1]!.status).toBe('conflict');
    expect(preview.rows[1]!.proposedAction).toBe('skip');
    expect(preview.rows[2]!.status).toBe('duplicate');
    expect(preview.rows[2]!.proposedAction).toBe('skip');
    expect(preview.rows[3]!.status).toBe('invalid');
    expect(preview.rows[3]!.proposedAction).toBe('reject');
    expect(preview.rows[3]!.errors.length).toBeGreaterThanOrEqual(3);
    expect(preview.rows[4]!.status).toBe('valid');
  });

  it('flags mixed JSON template rows deterministically', () => {
    const preview = previewTemplateImport({
      content: SAMPLE_TEMPLATES.mixedJson,
      format: 'json',
      existingEventIds: existingIds,
    });

    expect(preview.isTemplateValid).toBe(true);
    expect(preview.totalRows).toBe(4);
    expect(preview.validCount).toBe(1);
    expect(preview.conflictCount).toBe(1);
    expect(preview.duplicateCount).toBe(1);
    expect(preview.invalidCount).toBe(1);
  });

  it('strips UTF-8 BOM, supports embedded newlines in CSV, and rejects mismatched columns or missing JSON fields', () => {
    const bomCsv =
      '\uFEFFeventId,note\nEVT-1,"Line 1\nLine 2"';
    const parsed = parseCsvContent(bomCsv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows[0]).toEqual({ eventId: 'EVT-1', note: 'Line 1\nLine 2' });

    const badColCsv =
      'eventId,occurredAt,actor,action,entityType,entityId,changedFields\nEVT-1,2026-10-16T09:00:00Z';
    const badCsvPreview = previewTemplateImport({
      content: badColCsv,
      format: 'csv',
      existingEventIds: existingIds,
    });
    expect(badCsvPreview.isTemplateValid).toBe(false);
    expect(badCsvPreview.templateErrors[0]).toContain('column count');

    const badEnvelopePreview = previewTemplateImport({
      content: JSON.stringify({
        schemaVersion: '1.0',
        declaredFields: ['eventId'],
        records: [],
      }),
      format: 'json',
      existingEventIds: existingIds,
    });
    expect(badEnvelopePreview.isTemplateValid).toBe(false);
    expect(badEnvelopePreview.templateErrors.length).toBeGreaterThan(0);
  });
});
