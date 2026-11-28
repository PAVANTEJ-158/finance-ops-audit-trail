import { describe, expect, it } from 'vitest';
import {
  formatEnumLabel,
  normalizeSourceRecord,
  normalizeSourceRecords,
  parseStrictIsoTimestamp,
  reformatEventsForTimezone,
} from '../../src/domain/normalizer.ts';

describe('Normalizer', () => {
  it('validates strict ISO-8601 timestamps and rejects invalid calendar dates', () => {
    expect(parseStrictIsoTimestamp('2026-10-15T12:00:00Z').valid).toBe(true);
    expect(parseStrictIsoTimestamp('2026-10-15T12:00:00+05:30').valid).toBe(true);
    expect(parseStrictIsoTimestamp('not-a-timestamp').valid).toBe(false);
    expect(parseStrictIsoTimestamp('2026-02-30T12:00:00Z').valid).toBe(false);
    expect(parseStrictIsoTimestamp('2026-10-15').valid).toBe(false);
  });

  it('normalizes snake_case and camelCase source variants while preserving source timestamp', () => {
    const result = normalizeSourceRecord(
      {
        event_id: 'EVT-101',
        occurred_at: '2026-10-15T12:00:00+05:30',
        user: 'a.sharma@finops.internal',
        eventType: 'APPROVE',
        entity_type: 'INVOICE',
        entity_id: 'INV-440',
        changed_fields: ['status', 'approvalState'],
        before: { amount: 50000 },
        after: { amount: 75000 },
      },
      'UTC'
    );

    expect(result.error).toBeUndefined();
    expect(result.event).not.toBeNull();
    const ev = result.event!;
    expect(ev.eventId).toBe('EVT-101');
    expect(ev.sourceOccurredAt).toBe('2026-10-15T12:00:00+05:30');
    expect(ev.sourceTimezone).toBe('UTC+05:30');
    expect(ev.occurredAt).toBe('2026-10-15T06:30:00.000Z');
    expect(ev.displayTimestamp).toBe('2026-10-15 06:30:00');
    expect(ev.displayTimezone).toBe('UTC');
    // Sensitive before/after payloads must not be present on AuditEvent
    expect('before' in ev).toBe(false);
    expect('after' in ev).toBe(false);
  });

  it('reformats displayTimestamp consistently when switching display timezone', () => {
    const { events } = normalizeSourceRecords(
      [
        {
          eventId: 'EVT-200',
          occurredAt: '2026-10-15T12:00:00Z',
          actor: 'm.chen@finops.internal',
          action: 'CREATE',
          entityType: 'PAYMENT',
          entityId: 'PAY-100',
          changedFields: ['settlementStatus'],
        },
      ],
      'UTC'
    );

    const istEvents = reformatEventsForTimezone(events, 'Asia/Kolkata');
    expect(istEvents[0]!.displayTimezone).toBe('Asia/Kolkata');
    expect(istEvents[0]!.displayTimestamp).toBe('2026-10-15 17:30:00');
    expect(istEvents[0]!.sourceOccurredAt).toBe('2026-10-15T12:00:00Z');
  });

  it('records safe diagnostics for invalid source records without throwing', () => {
    const res = normalizeSourceRecords([
      {
        eventId: 'EVT-BAD',
        occurredAt: 'invalid-ts',
        actor: 'a.sharma@finops.internal',
        action: 'CREATE',
        entityType: 'INVOICE',
        entityId: 'INV-1',
        changedFields: ['status'],
      },
    ]);

    expect(res.events).toHaveLength(0);
    expect(res.diagnostics).toHaveLength(1);
    expect(res.diagnostics[0]!.eventId).toBe('EVT-BAD');
    expect(res.diagnostics[0]!.reason).toContain('Invalid ISO-8601');
  });

  it('handles null or non-object source entries safely without throwing', () => {
    const res = normalizeSourceRecords([null as never, 'bad' as never]);
    expect(res.events).toHaveLength(0);
    expect(res.diagnostics).toHaveLength(2);
    expect(res.diagnostics[0]!.reason).toContain('null or not an object');
  });

  it('formats enum labels into human-readable words', () => {
    expect(formatEnumLabel('LEDGER_ENTRY')).toBe('Ledger Entry');
    expect(formatEnumLabel('VENDOR_ACCOUNT')).toBe('Vendor Account');
    expect(formatEnumLabel('APPROVE')).toBe('Approve');
  });
});
