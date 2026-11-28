import { describe, expect, it } from 'vitest';
import { normalizeSourceRecords } from '../../src/domain/normalizer.ts';
import {
  buildAuditIndex,
  getFacetOptions,
  queryAuditEvents,
} from '../../src/domain/queryViewModel.ts';
import { generateSyntheticSourceRecords } from '../../src/fixtures/auditFixtures.ts';

describe('Query & View Model (Indexed Filtering & Sorting)', () => {
  const raw = generateSyntheticSourceRecords(1000);
  const { events } = normalizeSourceRecords(raw, 'UTC');
  const index = buildAuditIndex(events);

  it('sorts 1,000 events newest-first by default', () => {
    expect(index.events).toHaveLength(1000);
    for (let i = 1; i < index.events.length; i++) {
      expect(index.events[i - 1]!.occurredAtMs).toBeGreaterThanOrEqual(
        index.events[i]!.occurredAtMs
      );
    }
  });

  it('filters across entityType, actor, action, date range, and keyword', () => {
    const facets = getFacetOptions(index);
    expect(facets.entityTypes.length).toBeGreaterThan(0);
    expect(facets.actors.length).toBeGreaterThan(0);

    const sample = index.events[0]!;
    const filtered = queryAuditEvents(index, {
      entityType: sample.entityType,
      action: sample.action,
      actor: sample.actor,
      keyword: sample.entityId.slice(0, 4),
    });

    expect(filtered.length).toBeGreaterThan(0);
    for (const ev of filtered) {
      expect(ev.entityType).toBe(sample.entityType);
      expect(ev.action).toBe(sample.action);
      expect(ev.actor).toBe(sample.actor);
      expect(ev.entityId).toContain(sample.entityId.slice(0, 4));
    }
  });

  it('filters accurately by inclusive dateFrom and dateTo boundaries', () => {
    const filtered = queryAuditEvents(index, {
      dateFrom: '2026-10-14',
      dateTo: '2026-10-15',
    });

    const fromMs = Date.parse('2026-10-14T00:00:00.000Z');
    const toMs = Date.parse('2026-10-15T23:59:59.999Z');

    expect(filtered.length).toBeGreaterThan(0);
    for (const ev of filtered) {
      expect(ev.occurredAtMs).toBeGreaterThanOrEqual(fromMs);
      expect(ev.occurredAtMs).toBeLessThanOrEqual(toMs);
    }
  });

  it('returns empty array when facet combination has no matches', () => {
    const filtered = queryAuditEvents(index, {
      keyword: 'NON_EXISTENT_KEYWORD_XYZ_999',
    });
    expect(filtered).toEqual([]);
  });
});
