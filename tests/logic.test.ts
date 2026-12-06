/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import datasetJson from '../public/data/audit-events.json';
import mixedCsv from '../public/data/mixed.csv?raw';
import mixedJson from '../public/data/mixed.json';
import validCsv from '../public/data/valid.csv?raw';
import validJson from '../public/data/valid.json';
import {
  AUDIT_ACTIONS,
  AUDIT_ACTION_SET,
  DEFAULT_EXPORT_FIELDS,
  DEFAULT_FILTERS,
  RECORD_TYPES,
  RECORD_TYPE_DESCRIPTIONS,
  RECORD_TYPE_SET,
  SYNTHETIC_USER_DIRECTORY,
  applyImportSummary,
  buildActionDistribution,
  buildChronologicalInsight,
  buildCsvExport,
  buildDailyActivitySeries,
  buildExportFilename,
  buildJsonExport,
  buildJsonExportPreview,
  buildRecordTypeDistribution,
  buildUserActivityDistribution,
  buildUserDirectorySummaries,
  countAdvancedFilters,
  countByField,
  countPanelFilters,
  escapeCsvCell,
  filterEvents,
  formatChangesForExport,
  formatEventClock,
  formatEventTime,
  formatSummaryArrow,
  getActiveFilterChips,
  getDynamicDateLabel,
  getLocalTimezoneLabel,
  getSelectedEvents,
  getUniqueUsers,
  getUserInitials,
  getUserProfile,
  groupEventsByDate,
  hasActiveFilters,
  isSensitiveFieldName,
  isValidIsoTimestamp,
  loadStarredIds,
  neutralizeCsvFormula,
  parseCsvText,
  previewImportData,
  pruneSelectedIds,
  removeEventsByIds,
  resolveAllowedExportFields,
  restoreRemovedEvents,
  saveStarredIds,
  sortEventsNewestFirst,
  toLocalDateKey,
  toggleSelectAllVisible,
  toggleSelectedId,
  toggleStarredId,
  triggerBrowserDownload,
  validateDatasetPayload,
  validateImportFile,
} from '../src/logic';
import type { AuditDataset, AuditEvent, ExportFieldKey, VersionedJsonExport } from '../src/types';

function extractIsoDatePart(timestamp: string): string {
  return timestamp.slice(0, 10);
}

describe('Stage 2 Foundation — Synthetic Dataset', () => {
  const dataset = datasetJson as AuditDataset;

  it('contains approximately 250 synthetic events with unique IDs', () => {
    expect(dataset.synthetic).toBe(true);
    expect(dataset.periodStart).toBe('2026-12-01');
    expect(dataset.periodEnd).toBe('2026-12-07');
    expect(dataset.events.length).toBe(250);
    expect(dataset.totalEvents).toBe(dataset.events.length);

    const idSet = new Set(dataset.events.map((event) => event.id));
    expect(idSet.size).toBe(dataset.events.length);

    // Verify 9 fictional demonstration identities and sequential numeric record IDs (0..249)
    expect(getUniqueUsers(dataset.events)).toEqual([
      'Amara Okafor',
      'Clara Lindholm',
      'Daniel Brooks',
      'Hannah Gallagher',
      'Kenji Sato',
      'Lucas Ferreira',
      'Maya Patel',
      'Nadia Novak',
      'Tariq Al-Mansoor',
    ]);
    expect(dataset.events.map((event) => event.recordId)).toEqual(
      Array.from({ length: 250 }, (_, index) => String(index)),
    );
  });

  it('represents all 7 record types and all 5 actions', () => {
    const typeCounts = countByField(dataset.events, (event) => event.recordType);
    const actionCounts = countByField(dataset.events, (event) => event.action);

    for (const recordType of RECORD_TYPES) {
      expect(typeCounts.get(recordType) ?? 0).toBeGreaterThan(0);
    }

    for (const action of AUDIT_ACTIONS) {
      expect(actionCounts.get(action) ?? 0).toBeGreaterThan(0);
    }
  });

  it('has valid required fields, valid timestamps in 1–7 Dec 2026, and varied timezone offsets', () => {
    const offsets = new Set<string>();
    const sensitivePattern = /\b(password|secret|token|cardNumber|accountNumber)\b/i;

    for (const event of dataset.events) {
      expect(event.id.trim().length).toBeGreaterThan(0);
      expect(event.user.trim().length).toBeGreaterThan(0);
      expect(event.recordId.trim().length).toBeGreaterThan(0);
      expect(event.summary.trim().length).toBeGreaterThan(0);
      expect(event.source).toBe('synthetic');
      expect(RECORD_TYPE_SET.has(event.recordType)).toBe(true);
      expect(AUDIT_ACTION_SET.has(event.action)).toBe(true);
      expect(Array.isArray(event.changes)).toBe(true);
      expect(event.changes.length).toBeGreaterThan(0);

      const parsedMs = Date.parse(event.timestamp);
      expect(Number.isNaN(parsedMs)).toBe(false);

      const localDatePart = extractIsoDatePart(event.timestamp);
      const utcDatePart = new Date(parsedMs).toISOString().slice(0, 10);
      expect(localDatePart >= '2026-12-01' && localDatePart <= '2026-12-07').toBe(true);
      expect(utcDatePart >= '2026-12-01' && utcDatePart <= '2026-12-07').toBe(true);

      const offsetMatch = event.timestamp.match(/(Z|[+-]\d{2}:\d{2})$/);
      expect(offsetMatch).not.toBeNull();
      if (offsetMatch) {
        offsets.add(offsetMatch[1]);
      }

      expect(sensitivePattern.test(JSON.stringify(event.changes))).toBe(false);
    }

    expect(offsets.size).toBeGreaterThanOrEqual(5);
  });
});

describe('Stage 2 Foundation — Import Demonstration Fixtures', () => {
  const dataset = datasetJson as AuditDataset;
  const existingIds = new Set(dataset.events.map((event) => event.id));

  it('validates valid.csv has 6 clean parseable rows with no conflicts', () => {
    const rows = parseCsvText(validCsv);
    const headers = rows[0];
    const dataRows = rows.slice(1);

    expect(headers).toContain('id');
    expect(headers).toContain('recordType');
    expect(dataRows.length).toBe(6);

    const seen = new Set<string>();
    for (const row of dataRows) {
      const [id, timestamp, user, action, recordType, recordId] = row;
      expect(id.trim().length).toBeGreaterThan(0);
      expect(user.trim().length).toBeGreaterThan(0);
      expect(recordId.trim().length).toBeGreaterThan(0);
      expect(Number.isNaN(Date.parse(timestamp))).toBe(false);
      expect(AUDIT_ACTION_SET.has(action)).toBe(true);
      expect(RECORD_TYPE_SET.has(recordType)).toBe(true);
      expect(seen.has(id)).toBe(false);
      expect(existingIds.has(id)).toBe(false);
      seen.add(id);
    }
  });

  it('validates mixed.csv parses quoted commas and includes expected fixture cases', () => {
    const rows = parseCsvText(mixedCsv);
    const headers = rows[0];
    const dataRows = rows.slice(1);

    expect(headers.length).toBe(12);
    expect(dataRows.length).toBe(10);
    expect(dataRows.every((row) => row.length === headers.length)).toBe(true);
    expect(dataRows[0][6]).toContain('Pending -> Approved, Net 30');

    const ids = dataRows.map((row) => row[0]);
    expect(ids.filter((id) => id === 'IMP-CSV-1001').length).toBe(2);
    expect(ids.some((id) => existingIds.has(id))).toBe(true);
    expect(dataRows.some((row) => row[2].trim() === '' || row[5].trim() === '')).toBe(true);
    expect(dataRows.some((row) => Number.isNaN(Date.parse(row[1])))).toBe(true);
  });

  it('validates valid.json has 6 clean records (including camelCase and snake_case)', () => {
    const records = validJson as Array<Record<string, unknown>>;
    expect(Array.isArray(records)).toBe(true);
    expect(records.length).toBe(6);

    const hasSnakeCase = records.some((item) => 'record_type' in item && 'record_id' in item);
    expect(hasSnakeCase).toBe(true);

    const seenIds = new Set<string>();
    for (const item of records) {
      const id = String(item.id ?? '').trim();
      const user = String(item.user ?? '').trim();
      const recordType = String(item.recordType ?? item.record_type ?? '').trim();
      const recordId = String(item.recordId ?? item.record_id ?? '').trim();
      const action = String(item.action ?? '').trim();
      const timestamp = String(item.timestamp ?? '').trim();

      expect(id.length).toBeGreaterThan(0);
      expect(user.length).toBeGreaterThan(0);
      expect(seenIds.has(id)).toBe(false);
      expect(existingIds.has(id)).toBe(false);
      expect(recordId.length).toBeGreaterThan(0);
      expect(RECORD_TYPE_SET.has(recordType)).toBe(true);
      expect(AUDIT_ACTION_SET.has(action)).toBe(true);
      expect(Number.isNaN(Date.parse(timestamp))).toBe(false);
      seenIds.add(id);
    }
  });

  it('validates mixed.json parses cleanly and includes expected fixture cases', () => {
    const records = mixedJson as Array<Record<string, unknown>>;
    expect(Array.isArray(records)).toBe(true);
    expect(records.length).toBe(10);

    const ids = records.map((item) => String(item.id ?? '').trim());
    expect(ids.filter((id) => id === 'IMP-JSON-1001').length).toBe(2);
    expect(ids.some((id) => existingIds.has(id))).toBe(true);
    expect(ids.some((id) => id === '')).toBe(true);
    expect(records.some((item) => Number.isNaN(Date.parse(String(item.timestamp ?? ''))))).toBe(true);
  });
});

describe('Stage 2 Fixes — CSV Parser & Runtime Dataset Validation', () => {
  it('strips UTF-8 BOM and parses quoted commas, escaped quotes, CRLF, LF, and empty input', () => {
    expect(parseCsvText('')).toEqual([]);

    const bomAndCrlf = '\uFEFFid,summary,notes\r\n"EVT-1","Approved ""Batch A"", Net 30",Clean\r\nEVT-2,Simple,LF\n';
    expect(parseCsvText(bomAndCrlf)).toEqual([
      ['id', 'summary', 'notes'],
      ['EVT-1', 'Approved "Batch A", Net 30', 'Clean'],
      ['EVT-2', 'Simple', 'LF'],
    ]);
  });

  it('rejects malformed CSV quoted fields with descriptive errors', () => {
    expect(() => parseCsvText('id,summary\nEVT-1,"unclosed quote')).toThrow(/unclosed quoted field/i);
    expect(() => parseCsvText('id,summary\nEVT-1,"closed"extra')).toThrow(/unexpected character after closing quote/i);
    expect(() => parseCsvText('id,summary\nEVT-1,bad"quote')).toThrow(/unexpected quote in unquoted field/i);
  });

  it('validates dataset payload structure and rejects malformed payloads', () => {
    expect(() => validateDatasetPayload(null)).toThrow(/JSON object/i);
    expect(() =>
      validateDatasetPayload({
        datasetName: 'Test',
        synthetic: true,
        periodStart: '2026-12-01',
        periodEnd: '2026-12-07',
        events: 'not-an-array',
      }),
    ).toThrow(/missing events array/i);

    expect(() =>
      validateDatasetPayload({
        datasetName: 'Test',
        synthetic: true,
        periodStart: '2026-12-01',
        periodEnd: '2026-12-07',
        events: [
          {
            id: 'EVT-1',
            timestamp: 'invalid-date',
            user: 'Priya Nair',
            action: 'Created',
            recordType: 'Invoice',
            recordId: 'INV-1',
            summary: 'Test',
            changes: [],
          },
        ],
      }),
    ).toThrow(/invalid timestamp/i);

    expect(() =>
      validateDatasetPayload({
        datasetName: 'Test',
        synthetic: true,
        periodStart: '2026-12-01',
        periodEnd: '2026-12-07',
        events: [
          {
            id: 'EVT-2',
            timestamp: '2026-02-31T10:00:00Z',
            user: 'Priya Nair',
            action: 'Created',
            recordType: 'Invoice',
            recordId: 'INV-2',
            summary: 'Test rollover rejection',
            changes: [],
          },
        ],
      }),
    ).toThrow(/invalid timestamp/i);
  });

  it('ignores __proto__, constructor, and prototype CSV headers without polluting records', () => {
    const csvWithSpecialHeaders = [
      'id,timestamp,user,action,recordType,recordId,summary,__proto__,constructor,prototype',
      'IMP-SAFE-1,2026-12-05T10:00:00Z,User A,Created,Invoice,900,Status: Draft,polluted,polluted,polluted',
    ].join('\n');

    const result = previewImportData(csvWithSpecialHeaders, 'csv', new Set());
    expect(result.ok).toBe(true);
    expect(result.summary?.imported).toBe(1);
    const importedEvent = result.summary?.rows[0]?.event;
    expect(importedEvent?.id).toBe('IMP-SAFE-1');
    expect(importedEvent?.user).toBe('User A');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('Stage 2 Foundation — Dynamic Date Grouping', () => {
  it('computes Today, Yesterday, and formatted dates dynamically from a reference Date', () => {
    const referenceNow = new Date(2026, 11, 5, 14, 0, 0); // 5 Dec 2026 local
    expect(getDynamicDateLabel('2026-12-05T09:15:00', referenceNow)).toBe('Today');
    expect(getDynamicDateLabel('2026-12-04T18:30:00', referenceNow)).toBe('Yesterday');

    const earlierLabel = getDynamicDateLabel('2026-12-01T10:00:00', referenceNow);
    expect(earlierLabel).not.toBe('Today');
    expect(earlierLabel).not.toBe('Yesterday');
    expect(earlierLabel).toContain('2026');

    // When system date is outside 1–7 Dec 2026, none of the synthetic events show as Today/Yesterday
    const outsideWindowNow = new Date(2026, 11, 20, 10, 0, 0);
    expect(getDynamicDateLabel('2026-12-07T10:00:00', outsideWindowNow)).not.toBe('Today');
    expect(getDynamicDateLabel('2026-12-07T10:00:00', outsideWindowNow)).not.toBe('Yesterday');
  });

  it('handles invalid timestamps and explicit timezone offsets cleanly', () => {
    const referenceNow = new Date(2026, 11, 5, 14, 0, 0);
    expect(getDynamicDateLabel('not-a-timestamp', referenceNow)).toBe('Invalid Date');

    const offsets = ['2026-12-05T12:00:00Z', '2026-12-05T12:00:00+05:30', '2026-12-05T12:00:00-05:00'];
    for (const ts of offsets) {
      const parsed = new Date(ts);
      const localKey = toLocalDateKey(parsed);
      const label = getDynamicDateLabel(ts, parsed);
      expect(localKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(label).toBe('Today');
    }
  });
});

describe('Stage 3 Main Experience — Sorting, Filtering, Grouping, and Starring', () => {
  const sampleEvents: AuditEvent[] = [
    {
      id: 'EVT-1',
      timestamp: '2026-12-03T09:00:00',
      user: 'Priya Nair',
      action: 'Created',
      recordType: 'Invoice',
      recordId: 'INV-1001',
      summary: 'Created invoice INV-1001',
      changes: [{ field: 'status', before: null, after: 'Draft' }],
      source: 'synthetic',
    },
    {
      id: 'EVT-2',
      timestamp: '2026-12-05T14:30:00',
      user: 'Liam O\'Connor',
      action: 'Approved',
      recordType: 'Payment',
      recordId: 'PAY-2002',
      summary: 'Approved batch wire payment',
      changes: [{ field: 'approvalTier', before: 'Tier 1', after: 'Dual Sign-Off' }],
      source: 'synthetic',
    },
    {
      id: 'EVT-3',
      timestamp: '2026-12-04T11:15:00',
      user: 'Hannah Chen',
      action: 'Updated',
      recordType: 'Expense',
      recordId: 'EXP-3003',
      summary: 'Updated expense costCenter',
      changes: [{ field: 'costCenter', before: 'CC-104 Ops', after: 'CC-215 Engineering' }],
      source: 'synthetic',
    },
  ];

  it('sorts events newest-first without mutating the input array', () => {
    const sorted = sortEventsNewestFirst(sampleEvents);
    expect(sorted.map((event) => event.id)).toEqual(['EVT-2', 'EVT-3', 'EVT-1']);
    expect(sampleEvents.map((event) => event.id)).toEqual(['EVT-1', 'EVT-2', 'EVT-3']);
  });

  it('filters by search keywords, user, action, recordType, date range, and starredOnly', () => {
    const starred = new Set(['EVT-1', 'EVT-3']);

    // Search by user, record ID, and nested changed-field keyword
    expect(filterEvents(sampleEvents, { ...DEFAULT_FILTERS, search: 'priya' }, starred).map((e) => e.id)).toEqual(['EVT-1']);
    expect(filterEvents(sampleEvents, { ...DEFAULT_FILTERS, search: 'PAY-2002' }, starred).map((e) => e.id)).toEqual(['EVT-2']);
    expect(filterEvents(sampleEvents, { ...DEFAULT_FILTERS, search: 'Engineering' }, starred).map((e) => e.id)).toEqual(['EVT-3']);

    // Dropdown filters
    expect(filterEvents(sampleEvents, { ...DEFAULT_FILTERS, user: 'Hannah Chen' }, starred).map((e) => e.id)).toEqual(['EVT-3']);
    expect(filterEvents(sampleEvents, { ...DEFAULT_FILTERS, action: 'Approved' }, starred).map((e) => e.id)).toEqual(['EVT-2']);
    expect(filterEvents(sampleEvents, { ...DEFAULT_FILTERS, recordType: 'Invoice' }, starred).map((e) => e.id)).toEqual(['EVT-1']);

    // Date range filters + out-of-range handling
    expect(
      filterEvents(
        sampleEvents,
        { ...DEFAULT_FILTERS, dateFrom: '2026-12-04', dateTo: '2026-12-05' },
        starred,
      ).map((e) => e.id),
    ).toEqual(['EVT-2', 'EVT-3']);
    expect(
      filterEvents(sampleEvents, { ...DEFAULT_FILTERS, dateFrom: '2026-12-10' }, starred),
    ).toEqual([]);

    // Starred-only filter
    expect(filterEvents(sampleEvents, { ...DEFAULT_FILTERS, starredOnly: true }, starred).map((e) => e.id)).toEqual([
      'EVT-1',
      'EVT-3',
    ]);
  });

  it('groups events newest-first by dynamic calendar date with accurate counts', () => {
    const referenceNow = new Date(2026, 11, 5, 18, 0, 0);
    const sameDayExtra: AuditEvent = {
      ...sampleEvents[1],
      id: 'EVT-4',
      timestamp: '2026-12-05T08:00:00',
    };
    const groups = groupEventsByDate([...sampleEvents, sameDayExtra], referenceNow);

    expect(groups.map((g) => g.label)).toEqual(['Today', 'Yesterday', '3 Dec 2026']);
    expect(groups.map((g) => g.count)).toEqual([2, 1, 1]);
    expect(groups[0].events.map((e) => e.id)).toEqual(['EVT-2', 'EVT-4']);
  });

  it('toggles, loads, and persists starred event IDs safely with storage fallback', () => {
    const first = toggleStarredId(new Set(), 'EVT-1');
    expect(first.has('EVT-1')).toBe(true);
    const second = toggleStarredId(first, 'EVT-1');
    expect(second.has('EVT-1')).toBe(false);

    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };

    saveStarredIds(new Set(['EVT-10', 'EVT-20']), mockStorage);
    const loaded = loadStarredIds(mockStorage);
    expect(Array.from(loaded)).toEqual(['EVT-10', 'EVT-20']);

    // Corrupt JSON in storage must fall back safely to an empty Set
    store.set('finance-ops-starred-events', '{not-valid-json');
    expect(loadStarredIds(mockStorage).size).toBe(0);
  });

  it('extracts sorted unique users and formats valid/invalid event times', () => {
    expect(getUniqueUsers([...sampleEvents, sampleEvents[0]])).toEqual([
      'Hannah Chen',
      'Liam O\'Connor',
      'Priya Nair',
    ]);
    expect(formatEventTime('not-a-time')).toBe('Invalid Time');
    expect(formatEventTime('2026-12-05T14:30:00Z')).toMatch(/\d{2}:\d{2}/);
  });

  it('supports combined multi-filter queries, helper counters, and inverted date ranges', () => {
    const starred = new Set(['EVT-1', 'EVT-2']);
    expect(hasActiveFilters(DEFAULT_FILTERS)).toBe(false);
    expect(countAdvancedFilters(DEFAULT_FILTERS)).toBe(0);

    const combined = {
      ...DEFAULT_FILTERS,
      user: 'Liam O\'Connor',
      action: 'Approved' as const,
      recordType: 'Payment' as const,
      dateFrom: '2026-12-05',
      dateTo: '2026-12-05',
      starredOnly: true,
      search: 'Dual Sign-Off',
    };
    expect(hasActiveFilters(combined)).toBe(true);
    expect(countAdvancedFilters(combined)).toBe(5);
    expect(filterEvents(sampleEvents, combined, starred).map((e) => e.id)).toEqual(['EVT-2']);

    // Inverted date range returns empty array cleanly
    expect(
      filterEvents(
        sampleEvents,
        { ...DEFAULT_FILTERS, dateFrom: '2026-12-06', dateTo: '2026-12-02' },
        starred,
      ),
    ).toEqual([]);
  });
});

describe('Stage 4 — Import Center (Validation, Normalization, Preview, Simulated Apply)', () => {
  const dataset = datasetJson as AuditDataset;
  const existingIds = new Set(dataset.events.map((event) => event.id));

  it('validates uploaded file extensions and size limits', () => {
    expect(validateImportFile('valid.csv', 1024)).toEqual({ ok: true, format: 'csv' });
    expect(validateImportFile('MIXED.JSON', 512)).toEqual({ ok: true, format: 'json' });
    expect(validateImportFile('notes.txt', 100).ok).toBe(false);
    expect(validateImportFile('empty.csv', 0).ok).toBe(false);
    expect(validateImportFile('huge.json', 3 * 1024 * 1024).ok).toBe(false);
  });

  it('validates ISO timestamps and rejects calendar rollovers', () => {
    expect(isValidIsoTimestamp('2026-12-05T09:15:00+05:30')).toBe(true);
    expect(isValidIsoTimestamp('2026-12-05T09:15:00Z')).toBe(true);
    expect(isValidIsoTimestamp('2026-02-31T10:00:00Z')).toBe(false);
    expect(isValidIsoTimestamp('2026-13-45 bad-date')).toBe(false);
    expect(isValidIsoTimestamp('12345')).toBe(false);
  });

  it('previews valid.csv cleanly without mutating existing state', () => {
    const originalLength = dataset.events.length;
    const preview = previewImportData(validCsv, 'csv', existingIds);

    expect(preview.ok).toBe(true);
    expect(preview.summary).not.toBeNull();
    expect(preview.summary?.totalRows).toBe(6);
    expect(preview.summary?.imported).toBe(6);
    expect(preview.summary?.skipped).toBe(0);
    expect(preview.summary?.rows.every((row) => row.event?.source === 'simulated-import')).toBe(true);
    // Preview must never mutate existing dataset or IDs Set
    expect(dataset.events.length).toBe(originalLength);
    expect(existingIds.has('IMP-CSV-0001')).toBe(false);
  });

  it('previews valid.json and normalizes snake_case and camelCase fields', () => {
    const preview = previewImportData(JSON.stringify(validJson), 'json', existingIds);
    expect(preview.ok).toBe(true);
    expect(preview.summary?.imported).toBe(6);
    expect(preview.summary?.skipped).toBe(0);

    const snakeRow = preview.summary?.rows.find((row) => row.id === 'IMP-JSON-0003');
    expect(snakeRow?.event?.recordType).toBe('Purchase Order');
    expect(snakeRow?.event?.recordId).toBe('264');
    expect(snakeRow?.event?.timestamp).toBe('2026-12-06T09:50:00-05:00');
  });

  it('classifies mixed.csv into exact valid, duplicate, conflict, and invalid counts', () => {
    const preview = previewImportData(mixedCsv, 'csv', existingIds);
    expect(preview.ok).toBe(true);
    expect(preview.summary).toMatchObject({
      totalRows: 10,
      imported: 3,
      skipped: 7,
      duplicate: 1,
      conflict: 2,
      invalid: 4,
    });

    const quotedRow = preview.summary?.rows.find((row) => row.id === 'IMP-CSV-1001' && row.status === 'imported');
    expect(quotedRow?.event?.summary).toContain('Pending -> Approved, Net 30');
  });

  it('classifies mixed.json into exact valid, duplicate, conflict, and invalid counts', () => {
    const preview = previewImportData(JSON.stringify(mixedJson), 'json', existingIds);
    expect(preview.ok).toBe(true);
    expect(preview.summary).toMatchObject({
      totalRows: 10,
      imported: 3,
      skipped: 7,
      duplicate: 1,
      conflict: 2,
      invalid: 4,
    });

    const snakeRow = preview.summary?.rows.find((row) => row.id === 'IMP-JSON-1002');
    expect(snakeRow?.status).toBe('imported');
    expect(snakeRow?.event?.recordType).toBe('Account');
  });

  it('handles UTF-8 BOM, escaped double quotes, CRLF, sensitive fields, and malformed files gracefully', () => {
    const bomCsv =
      '\uFEFFid,timestamp,user,action,recordType,recordId,summary,changedField,beforeValue,afterValue\r\n' +
      'IMP-BOM-1,2026-12-05T10:00:00Z,Priya Nair,Updated,Invoice,INV-88,"Updated ""Net 30"", verified",status,Draft,Approved\r\n' +
      'IMP-BAD-SEC,2026-12-05T10:05:00Z,Priya Nair,Updated,Account,ACC-88,Sensitive change,accountNumber,1234,5678\r\n';

    const preview = previewImportData(bomCsv, 'csv', existingIds);
    expect(preview.ok).toBe(true);
    expect(preview.summary?.imported).toBe(1);
    expect(preview.summary?.invalid).toBe(1);
    expect(preview.summary?.rows[0].event?.summary).toBe('Updated "Net 30", verified');
    expect(preview.summary?.rows[1].reason).toMatch(/sensitive/i);

    const badCsv = previewImportData('id,summary\nEVT-1,"unclosed', 'csv', existingIds);
    expect(badCsv.ok).toBe(false);
    expect(badCsv.fileError).toMatch(/unclosed quoted field/i);

    const badJson = previewImportData('{not valid json', 'json', existingIds);
    expect(badJson.ok).toBe(false);
    expect(badJson.fileError).toMatch(/malformed json/i);
  });

  it('applies only eligible records and blocks duplicate IDs on repeated imports', () => {
    const preview = previewImportData(mixedCsv, 'csv', existingIds);
    expect(preview.summary).not.toBeNull();
    if (!preview.summary) return;

    const firstApply = applyImportSummary(dataset.events, preview.summary);
    expect(firstApply.appliedSummary).toMatchObject({
      totalRows: 10,
      imported: 3,
      skipped: 7,
      duplicate: 1,
      conflict: 2,
      invalid: 4,
    });
    expect(firstApply.nextEvents.length).toBe(253);
    // Original 250 dataset array stays untouched
    expect(dataset.events.length).toBe(250);

    // Attempting to apply the exact same preview summary again skips all 3 as conflicts
    const repeatApply = applyImportSummary(firstApply.nextEvents, preview.summary);
    expect(repeatApply.appliedSummary.imported).toBe(0);
    expect(repeatApply.appliedSummary.conflict).toBe(5);
    expect(repeatApply.nextEvents.length).toBe(253);
  });
});

describe('Stage 4 — Export Center (Allowlist, Escaping, Formula Protection, JSON & Integration)', () => {
  const dataset = datasetJson as AuditDataset;
  const existingIds = new Set(dataset.events.map((event) => event.id));

  it('enforces explicit field allowlist in canonical header order', () => {
    const requested: ExportFieldKey[] = ['notes', 'id', 'nonExistentSecret' as ExportFieldKey, 'user'];
    expect(resolveAllowedExportFields(requested)).toEqual(['id', 'user', 'notes']);
  });

  it('protects spreadsheet formulas without corrupting ordinary text', () => {
    expect(neutralizeCsvFormula('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(neutralizeCsvFormula('+1234')).toBe("'+1234");
    expect(neutralizeCsvFormula('-cmd')).toBe("'-cmd");
    expect(neutralizeCsvFormula('@malicious')).toBe("'@malicious");
    expect(neutralizeCsvFormula('  =1+1')).toBe("'  =1+1");
    expect(neutralizeCsvFormula('Approved invoice Net 30')).toBe('Approved invoice Net 30');

    expect(escapeCsvCell('=HYPERLINK("http://x","click")')).toBe('"\'=HYPERLINK(""http://x"",""click"")"');
    expect(escapeCsvCell('Line 1\nLine 2, "quoted"')).toBe('"Line 1\nLine 2, ""quoted"""');
  });

  it('serializes filtered CSV and versioned JSON exports accurately (including empty results)', () => {
    const trickyEvent: AuditEvent = {
      id: 'EXP-TEST-1',
      timestamp: '2026-12-05T12:00:00Z',
      user: 'Priya Nair',
      action: 'Updated',
      recordType: 'Invoice',
      recordId: 'INV-999',
      summary: '=CMD("calc"), "quoted"\nline2',
      changes: [{ field: 'status', before: 'Draft', after: 'Approved' }],
      source: 'simulated-import',
      department: 'Accounts Payable',
    };

    const csv = buildCsvExport([trickyEvent], ['id', 'user', 'summary']);
    const parsedBack = parseCsvText(csv);
    expect(parsedBack[0]).toEqual(['id', 'user', 'summary']);
    expect(parsedBack[1]).toEqual(['EXP-TEST-1', 'Priya Nair', '\'=CMD("calc"), "quoted"\nline2']);

    const jsonString = buildJsonExport([trickyEvent], ['id', 'recordId'], new Date('2026-12-05T15:00:00Z'));
    const parsedJson = JSON.parse(jsonString) as VersionedJsonExport;
    expect(parsedJson.schemaVersion).toBe('1.0');
    expect(parsedJson.synthetic).toBe(true);
    expect(parsedJson.recordCount).toBe(1);
    expect(parsedJson.fields).toEqual(['id', 'recordId']);
    expect(parsedJson.records).toEqual([{ id: 'EXP-TEST-1', recordId: 'INV-999' }]);

    // Empty filtered export handling
    expect(buildCsvExport([], ['id', 'user'])).toBe('id,user\r\n');
    const emptyJson = JSON.parse(buildJsonExport([], DEFAULT_EXPORT_FIELDS)) as VersionedJsonExport;
    expect(emptyJson.recordCount).toBe(0);
    expect(emptyJson.records).toEqual([]);

    expect(buildExportFilename('csv', new Date(2026, 11, 5))).toBe('finance-ops-audit-trail-2026-12-05.csv');
    expect(buildExportFilename('json', new Date(2026, 11, 5))).toBe('finance-ops-audit-trail-2026-12-05.json');
  });

  it('integrates imported events seamlessly into search, filters, sorting, grouping, starring, and export', () => {
    const preview = previewImportData(validCsv, 'csv', existingIds);
    expect(preview.summary).not.toBeNull();
    if (!preview.summary) return;

    const { nextEvents } = applyImportSummary(dataset.events, preview.summary);
    expect(nextEvents.length).toBe(256);

    const starred = toggleStarredId(new Set(), 'IMP-CSV-0006');
    const filtered = filterEvents(
      nextEvents,
      { ...DEFAULT_FILTERS, recordType: 'Account', starredOnly: true },
      starred,
    );
    expect(filtered.map((e) => e.id)).toEqual(['IMP-CSV-0006']);

    const groups = groupEventsByDate(filtered, new Date(2026, 11, 5, 12, 0, 0));
    expect(groups.length).toBe(1);
    expect(groups[0].count).toBe(1);

    const sortedAll = sortEventsNewestFirst(nextEvents);
    expect(sortedAll.length).toBe(256);
    expect(sortedAll.filter((e) => e.source === 'synthetic').length).toBe(250);
    expect(sortedAll.filter((e) => e.source === 'simulated-import').length).toBe(6);

    const exportedCsv = buildCsvExport(filtered, ['id', 'recordId', 'source']);
    expect(parseCsvText(exportedCsv)).toEqual([
      ['id', 'recordId', 'source'],
      ['IMP-CSV-0006', '255', 'simulated-import'],
    ]);
  });
});

describe('Stage 5 Phase 1 & 2 — Hardening & Branch Coverage', () => {
  const dataset = datasetJson as AuditDataset;
  const existingIds = new Set(dataset.events.map((event) => event.id));

  it('catches underscore-, hyphen-, and space-separated sensitive field names without false positives', () => {
    const blockedNames = [
      'account_number',
      'card_number',
      'api_key',
      'user_password',
      'auth_token',
      'card-number',
      'account number',
      'routing_number',
    ];
    for (const name of blockedNames) {
      expect(isSensitiveFieldName(name)).toBe(true);
    }

    expect(isSensitiveFieldName('costCenter')).toBe(false);
    expect(isSensitiveFieldName('approvalTier')).toBe(false);
    expect(isSensitiveFieldName('paymentTerms')).toBe(false);

    const payload = JSON.stringify([
      {
        id: 'IMP-SEC-1',
        timestamp: '2026-12-05T10:00:00Z',
        user: 'Priya Nair',
        action: 'Updated',
        recordType: 'Account',
        recordId: 'ACC-100',
        summary: 'Attempted sensitive update',
        changes: [{ field: 'account_number', before: '1111', after: '2222' }],
      },
      {
        id: 'IMP-SEC-2',
        timestamp: '2026-12-05T10:05:00Z',
        user: 'Priya Nair',
        action: 'Updated',
        recordType: 'Vendor',
        recordId: 'VND-100',
        summary: 'Attempted api_key change',
        changed_field: 'api_key',
        before_value: 'old',
        after_value: 'new',
      },
    ]);

    const preview = previewImportData(payload, 'json', existingIds);
    expect(preview.ok).toBe(true);
    expect(preview.summary?.imported).toBe(0);
    expect(preview.summary?.invalid).toBe(2);
    expect(preview.summary?.rows[0].reason).toMatch(/sensitive/i);
    expect(preview.summary?.rows[1].reason).toMatch(/sensitive/i);
  });

  it('rejects non-primitive before/after values and invalid changes structures', () => {
    const payload = JSON.stringify([
      {
        id: 'IMP-OBJ-1',
        timestamp: '2026-12-05T10:00:00Z',
        user: 'Priya Nair',
        action: 'Updated',
        recordType: 'Invoice',
        recordId: 'INV-1',
        summary: 'Object before value',
        changes: [{ field: 'status', before: { nested: true }, after: 'Approved' }],
      },
      {
        id: 'IMP-OBJ-2',
        timestamp: '2026-12-05T10:05:00Z',
        user: 'Priya Nair',
        action: 'Updated',
        recordType: 'Invoice',
        recordId: 'INV-2',
        summary: 'Array afterValue',
        changedField: 'status',
        beforeValue: 'Draft',
        afterValue: ['Approved'],
      },
      {
        id: 'IMP-CHG-BAD-1',
        timestamp: '2026-12-05T10:10:00Z',
        user: 'Priya Nair',
        action: 'Updated',
        recordType: 'Invoice',
        recordId: 'INV-3',
        summary: 'Non-array changes',
        changes: 'not-an-array',
      },
      {
        id: 'IMP-CHG-BAD-2',
        timestamp: '2026-12-05T10:15:00Z',
        user: 'Priya Nair',
        action: 'Updated',
        recordType: 'Invoice',
        recordId: 'INV-4',
        summary: 'Missing change field name',
        changes: [{ before: 'Draft', after: 'Approved' }],
      },
    ]);

    const preview = previewImportData(payload, 'json', existingIds);
    expect(preview.ok).toBe(true);
    expect(preview.summary?.imported).toBe(0);
    expect(preview.summary?.invalid).toBe(4);
    expect(preview.summary?.rows[0].reason).toMatch(/primitive/i);
    expect(preview.summary?.rows[1].reason).toMatch(/primitive/i);
    expect(preview.summary?.rows[2].reason).toMatch(/changes must be an array/i);
    expect(preview.summary?.rows[3].reason).toMatch(/non-empty field name/i);
  });

  it('handles CSV header-only files and CSV column-count mismatches cleanly', () => {
    const headerOnly = previewImportData(
      'id,timestamp,user,action,recordType,recordId,summary\n',
      'csv',
      existingIds,
    );
    expect(headerOnly.ok).toBe(false);
    expect(headerOnly.fileError).toMatch(/no data rows/i);

    const mismatchedCsv =
      'id,timestamp,user,action,recordType,recordId,summary\n' +
      'IMP-MISMATCH,2026-12-05T10:00:00Z,Priya Nair,Created\n' +
      'IMP-OK-1,2026-12-05T10:05:00Z,Priya Nair,Created,Invoice,INV-501,Clean row\n';
    const preview = previewImportData(mismatchedCsv, 'csv', existingIds);
    expect(preview.ok).toBe(true);
    expect(preview.summary?.invalid).toBe(1);
    expect(preview.summary?.imported).toBe(1);
    expect(preview.summary?.rows[0].reason).toMatch(/Expected 7 columns but found 4/i);
  });

  it('handles JSON envelopes, empty/invalid JSON structures, non-object entries, and snake_case aliases', () => {
    const eventsEnvelope = JSON.stringify({
      events: [
        {
          event_id: 'IMP-ALIAS-1',
          created_at: '2026-12-05T09:00:00Z',
          user_name: 'Hannah Chen',
          event_action: 'Updated',
          record_type: 'Expense',
          record_id: 'EXP-777',
          change_summary: 'Updated via snake_case aliases',
          changed_field: 'category',
          before_value: 'Travel',
          after_value: 'Training',
        },
      ],
    });
    const envPreview = previewImportData(eventsEnvelope, 'json', existingIds);
    expect(envPreview.ok).toBe(true);
    expect(envPreview.summary?.imported).toBe(1);
    expect(envPreview.summary?.rows[0].event).toMatchObject({
      id: 'IMP-ALIAS-1',
      timestamp: '2026-12-05T09:00:00Z',
      user: 'Hannah Chen',
      action: 'Updated',
      recordType: 'Expense',
      recordId: 'EXP-777',
      summary: 'Updated via snake_case aliases',
      changes: [{ field: 'category', before: 'Travel', after: 'Training' }],
    });

    const recordsEnvelope = JSON.stringify({
      records: [
        42,
        null,
        {
          id: 'IMP-REC-1',
          timestamp: '2026-12-05T09:30:00Z',
          user: 'Priya Nair',
          action: 'Created',
          recordType: 'Vendor',
          recordId: 'VND-777',
          summary: 'From records envelope',
        },
      ],
    });
    const recPreview = previewImportData(recordsEnvelope, 'json', existingIds);
    expect(recPreview.ok).toBe(true);
    expect(recPreview.summary?.invalid).toBe(2);
    expect(recPreview.summary?.imported).toBe(1);

    expect(previewImportData('[]', 'json', existingIds).fileError).toMatch(/zero records/i);
    expect(previewImportData('{"foo":"bar"}', 'json', existingIds).fileError).toMatch(/must be an array/i);
    expect(previewImportData('"hello"', 'json', existingIds).fileError).toMatch(/must be an array/i);
  });

  it('handles empty export fields, newline formula protection, ASCII changes, JSON preview counts, and non-DOM download fallback', () => {
    expect(buildCsvExport(dataset.events.slice(0, 2), [])).toBe('');
    const zeroFieldJson = JSON.parse(buildJsonExport(dataset.events.slice(0, 2), [])) as VersionedJsonExport;
    expect(zeroFieldJson.fields).toEqual([]);
    expect(zeroFieldJson.recordCount).toBe(2);

    expect(neutralizeCsvFormula('\n=SUM(A1:A2)')).toBe("'\n=SUM(A1:A2)");
    expect(neutralizeCsvFormula('\r\n+cmd')).toBe("'\r\n+cmd");
    expect(formatChangesForExport([{ field: 'status', before: null, after: 'Draft' }])).toBe(
      'status: (none) -> Draft',
    );

    const previewJson = JSON.parse(
      buildJsonExportPreview(dataset.events.slice(0, 12), ['id', 'recordId'], 5),
    ) as VersionedJsonExport;
    expect(previewJson.recordCount).toBe(12);
    expect(previewJson.previewShowing).toBe(5);
    expect(previewJson.records.length).toBe(5);

    expect(triggerBrowserDownload('hello', 'test.txt', 'text/plain')).toBe(false);
  });

  it('builds chronological daily activity series and canonical action distribution from real events', () => {
    const fixedNow = new Date(2026, 11, 6, 12, 0, 0);
    const mayaEvents = filterEvents(
      dataset.events,
      { ...DEFAULT_FILTERS, user: 'Maya Patel' },
      new Set(),
    );
    const series = buildDailyActivitySeries(dataset.events, mayaEvents, fixedNow);

    expect(series.length).toBe(7);
    expect(series.map((p) => p.dateKey)).toEqual([...series.map((p) => p.dateKey)].sort());
    expect(series.reduce((sum, p) => sum + p.totalCount, 0)).toBe(250);
    expect(series.reduce((sum, p) => sum + p.filteredCount, 0)).toBe(mayaEvents.length);
    expect(series.find((p) => p.label === 'Today')?.isToday).toBe(true);

    const badTimestampEvent: AuditEvent = {
      ...dataset.events[0],
      id: 'BAD-TS',
      timestamp: 'not-a-timestamp',
    };
    const withBad = buildDailyActivitySeries([...dataset.events, badTimestampEvent], dataset.events, fixedNow);
    expect(withBad.length).toBe(7);

    const distribution = buildActionDistribution(dataset.events);
    expect(distribution.map((item) => item.action)).toEqual(AUDIT_ACTIONS);
    expect(distribution.reduce((sum, item) => sum + item.count, 0)).toBe(250);
    const pctSum = distribution.reduce((sum, item) => sum + item.percentage, 0);
    expect(pctSum).toBeGreaterThan(99);
    expect(pctSum).toBeLessThan(101);

    const emptyDistribution = buildActionDistribution([]);
    expect(emptyDistribution.length).toBe(5);
    expect(emptyDistribution.every((item) => item.count === 0 && item.percentage === 0)).toBe(true);
  });

  it('builds user activity distribution and factual chronological insights from real events', () => {
    const fixedNow = new Date(2026, 11, 6, 12, 0, 0);
    const userDist = buildUserActivityDistribution(dataset.events);
    expect(userDist.length).toBe(9);
    expect(userDist.reduce((sum, item) => sum + item.count, 0)).toBe(250);
    expect(userDist[0].count).toBeGreaterThan(userDist[userDist.length - 1].count);

    const insight = buildChronologicalInsight(dataset.events, fixedNow);
    expect(insight.latestEvent?.id).toBe(sortEventsNewestFirst(dataset.events)[0].id);
    expect(insight.peakDayCount).toBeGreaterThan(0);
    expect(insight.averagePerDay).toBeGreaterThan(0);
    expect(insight.approvals + insight.updates + insight.rejections).toBeLessThanOrEqual(250);

    const emptyInsight = buildChronologicalInsight([], fixedNow);
    expect(emptyInsight).toEqual({
      latestEvent: null,
      peakDayLabel: null,
      peakDayCount: 0,
      averagePerDay: 0,
      approvals: 0,
      updates: 0,
      rejections: 0,
    });
  });

  it('supports individual/visible selection, selected-only exports, and reversible removal', () => {
    const firstId = dataset.events[0].id;
    const secondId = dataset.events[1].id;

    let selected = toggleSelectedId(new Set(), firstId);
    selected = toggleSelectedId(selected, secondId);
    expect(Array.from(selected)).toEqual([firstId, secondId]);

    // Filter-scoped Select All preserves existing selections and toggles visible rows
    const mayaEvents = filterEvents(
      dataset.events,
      { ...DEFAULT_FILTERS, user: 'Maya Patel' },
      new Set(),
    );
    const withMaya = toggleSelectAllVisible(selected, mayaEvents);
    expect(withMaya.has(firstId)).toBe(true);
    expect(withMaya.has(secondId)).toBe(true);
    expect(mayaEvents.every((event) => withMaya.has(event.id))).toBe(true);

    // Toggling again when all visible are selected deselects Maya Patel rows only
    const withoutMaya = toggleSelectAllVisible(withMaya, mayaEvents);
    expect(mayaEvents.some((event) => withoutMaya.has(event.id))).toBe(false);

    // Selected-only exports never include unselected records and use -selected- filename
    const selectedOnly = getSelectedEvents(dataset.events, selected);
    expect(selectedOnly.map((e) => e.id).sort()).toEqual([firstId, secondId].sort());
    expect(buildExportFilename('csv', new Date(2026, 11, 5), 'selected')).toBe(
      'finance-ops-audit-trail-selected-2026-12-05.csv',
    );
    const exportedJson = JSON.parse(
      buildJsonExport(selectedOnly, ['id', 'user']),
    ) as VersionedJsonExport;
    expect(exportedJson.recordCount).toBe(2);
    expect(exportedJson.records.map((r) => r.id).sort()).toEqual([firstId, secondId].sort());

    const csvRows = parseCsvText(buildCsvExport(selectedOnly, ['id', 'recordId']));
    expect(csvRows.length).toBe(3); // header + 2 selected rows

    // Safe removal and session restore
    const { nextEvents, removedEvents } = removeEventsByIds(dataset.events, selected);
    expect(nextEvents.length).toBe(248);
    expect(removedEvents.length).toBe(2);
    expect(nextEvents.some((e) => selected.has(e.id))).toBe(false);

    const pruned = pruneSelectedIds(
      new Set([firstId, 'EVT-NON-EXISTENT', dataset.events[5].id]),
      new Set(nextEvents.map((e) => e.id)),
    );
    expect(Array.from(pruned)).toEqual([dataset.events[5].id]);

    const restored = restoreRemovedEvents(nextEvents, removedEvents);
    expect(restored.length).toBe(250);
    // Restoring twice must not duplicate IDs
    const restoredTwice = restoreRemovedEvents(restored, removedEvents);
    expect(restoredTwice.length).toBe(250);
  });

  it('formats Swiss Bento UI clock/timezone/arrows and builds RecordType distribution without mutating records', () => {
    expect(formatEventClock('2026-12-07T15:28:56+00:00')).toMatch(/^\d{2}:\d{2}$/);
    expect(formatEventClock('not-a-timestamp')).toBe('Invalid Time');

    expect(getLocalTimezoneLabel('2026-12-07T15:28:56+00:00').length).toBeGreaterThan(0);
    expect(getLocalTimezoneLabel('not-a-timestamp')).toBe('');

    expect(formatSummaryArrow('Status: Pending -> Approved')).toBe(
      'Status: Pending \u2192 Approved',
    );
    expect(formatSummaryArrow('Already clean summary')).toBe('Already clean summary');

    const recordDist = buildRecordTypeDistribution(dataset.events);
    expect(recordDist.length).toBe(RECORD_TYPES.length);
    expect(recordDist.reduce((sum, item) => sum + item.count, 0)).toBe(250);
    expect(recordDist[0].count).toBeGreaterThanOrEqual(recordDist[recordDist.length - 1].count);

    const emptyDist = buildRecordTypeDistribution([]);
    expect(emptyDist.length).toBe(RECORD_TYPES.length);
    expect(emptyDist.every((item) => item.count === 0 && item.percentage === 0)).toBe(true);
  });

  it('provides synthetic user directory summaries, record descriptions, and removable filter chips', () => {
    expect(SYNTHETIC_USER_DIRECTORY.length).toBe(9);
    expect(SYNTHETIC_USER_DIRECTORY.every((u) => u.synthetic)).toBe(true);
    for (const recordType of RECORD_TYPES) {
      expect(RECORD_TYPE_DESCRIPTIONS[recordType].length).toBeGreaterThan(10);
    }

    expect(getUserInitials('Maya Patel')).toBe('MP');
    expect(getUserInitials('Tariq Al-Mansoor')).toBe('TA');
    expect(getUserInitials('User B')).toBe('B');
    expect(getUserProfile('Maya Patel')).toMatchObject({
      role: 'AP Lead',
      department: 'Accounts Payable',
      isSyntheticProfile: true,
    });
    expect(getUserProfile('Imported Reviewer', 'Compliance')).toMatchObject({
      initials: 'IR',
      role: 'Imported Actor',
      department: 'Compliance',
      isSyntheticProfile: false,
    });

    const summaries = buildUserDirectorySummaries(dataset.events);
    expect(summaries.length).toBe(9);
    expect(summaries.reduce((sum, s) => sum + s.count, 0)).toBe(250);
    expect(summaries[0].user).toBe('Maya Patel');
    expect(summaries[0].count).toBe(42);
    expect(
      summaries[0].actionCounts.Approved +
        summaries[0].actionCounts.Updated +
        summaries[0].actionCounts.Rejected +
        summaries[0].actionCounts.Created +
        summaries[0].actionCounts.Deleted,
    ).toBe(42);

    const mixedFilter = {
      search: 'invoice',
      user: 'Maya Patel',
      action: 'Approved' as const,
      recordType: 'Invoice' as const,
      dateFrom: '2026-12-03',
      dateTo: '2026-12-03',
      starredOnly: true,
    };
    expect(countPanelFilters(mixedFilter, true)).toBe(6);
    expect(countPanelFilters(mixedFilter, false)).toBe(5);

    const chips = getActiveFilterChips(mixedFilter);
    expect(chips.map((c) => c.key)).toEqual([
      'search',
      'user',
      'action',
      'recordType',
      'date',
      'starredOnly',
    ]);
    expect(chips.find((c) => c.key === 'date')?.clearPatch).toEqual({
      dateFrom: '',
      dateTo: '',
    });
  });
});
