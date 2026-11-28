import { describe, expect, it } from 'vitest';
import {
  buildAuditExport,
  escapeCsvCell,
  resolveAllowlistedFields,
} from '../../src/domain/exportBuilder.ts';
import type { AuditEvent } from '../../src/domain/contracts.ts';

const SAMPLE_EVENTS: AuditEvent[] = [
  {
    eventId: 'EVT-001',
    occurredAt: '2026-10-15T12:00:00.000Z',
    occurredAtMs: Date.parse('2026-10-15T12:00:00.000Z'),
    displayTimestamp: '2026-10-15 12:00:00',
    displayTimezone: 'UTC',
    sourceOccurredAt: '2026-10-15T12:00:00Z',
    sourceTimezone: 'UTC',
    actor: 'a.sharma@finops.internal',
    action: 'APPROVE',
    entityType: 'INVOICE',
    entityId: 'INV-100',
    changedFields: ['status', 'approvalState'],
    changeSummary: 'Approved "Q3, Batch"\nLine 2',
  },
];

describe('Export Builder (Allowlist Projection & RFC 4180 CSV)', () => {
  it('enforces explicit allowlist and strips unknown/sensitive field names', () => {
    const resolved = resolveAllowlistedFields([
      'eventId',
      'actor',
      'before',
      'internalAmount',
      'eventId',
      'entityId',
    ]);
    expect(resolved).toEqual(['eventId', 'actor', 'entityId']);
  });

  it('throws if no allowlisted fields are selected', () => {
    expect(() =>
      buildAuditExport(SAMPLE_EVENTS, {
        selectedFields: [],
        format: 'csv',
      })
    ).toThrow(/At least one allowlisted field/);
  });

  it('escapes CSV commas, double quotes, and line breaks per RFC 4180', () => {
    expect(escapeCsvCell('plain')).toBe('plain');
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"');

    const output = buildAuditExport(SAMPLE_EVENTS, {
      selectedFields: ['eventId', 'changeSummary'],
      format: 'csv',
    });

    expect(output.headers).toEqual(['eventId', 'changeSummary']);
    expect(output.rowCount).toBe(1);
    expect(output.content).toBe(
      'eventId,changeSummary\r\nEVT-001,"Approved ""Q3, Batch""\nLine 2"'
    );
  });

  it('exports JSON with only selected allowlisted fields and exact rowCount', () => {
    const output = buildAuditExport(SAMPLE_EVENTS, {
      selectedFields: ['eventId', 'entityType', 'entityId'],
      format: 'json',
    });

    const parsed = JSON.parse(output.content);
    expect(parsed.schemaVersion).toBe('1.0');
    expect(parsed.rowCount).toBe(1);
    expect(parsed.fields).toEqual(['eventId', 'entityType', 'entityId']);
    expect(parsed.records[0]).toEqual({
      eventId: 'EVT-001',
      entityType: 'INVOICE',
      entityId: 'INV-100',
    });
    expect(parsed.records[0].actor).toBeUndefined();
  });

  it('neutralizes spreadsheet formula injection', () => {
    expect(escapeCsvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(escapeCsvCell('+1')).toBe("'+1");
    expect(escapeCsvCell('@cmd')).toBe("'@cmd");
    expect(escapeCsvCell('-5,1')).toBe('"\'-5,1"');
    expect(escapeCsvCell('\tcmd')).toBe("'\tcmd");
    expect(escapeCsvCell('\rcmd')).toBe('"\'\rcmd"');
    expect(escapeCsvCell('plain')).toBe('plain');
  });

  it('exports 0-row filtered results cleanly with headers in CSV and JSON', () => {
    const csvOut = buildAuditExport([], {
      selectedFields: ['eventId', 'actor'],
      format: 'csv',
    });
    expect(csvOut.rowCount).toBe(0);
    expect(csvOut.content).toBe('eventId,actor');

    const jsonOut = buildAuditExport([], {
      selectedFields: ['eventId', 'actor'],
      format: 'json',
    });
    const parsed = JSON.parse(jsonOut.content);
    expect(parsed.rowCount).toBe(0);
    expect(parsed.records).toEqual([]);
  });
});
