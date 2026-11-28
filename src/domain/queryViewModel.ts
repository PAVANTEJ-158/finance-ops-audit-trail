import type {
  AuditAction,
  AuditEvent,
  AuditFilterCriteria,
  EntityType,
} from './contracts.ts';

export interface AuditIndex {
  events: AuditEvent[];
  byEntityType: Map<EntityType, Set<number>>;
  byActor: Map<string, Set<number>>;
  byAction: Map<AuditAction, Set<number>>;
  eventIdSet: Set<string>;
}

function addToIndex<K>(map: Map<K, Set<number>>, key: K, idx: number): void {
  let set = map.get(key);
  if (!set) {
    set = new Set<number>();
    map.set(key, set);
  }
  set.add(idx);
}

/**
 * Builds indexed facet maps/sets and sorts events newest-first with deterministic tie-breaking.
 */
export function buildAuditIndex(events: AuditEvent[]): AuditIndex {
  const sorted = [...events].sort((a, b) => {
    if (b.occurredAtMs !== a.occurredAtMs) {
      return b.occurredAtMs - a.occurredAtMs;
    }
    return b.eventId.localeCompare(a.eventId);
  });

  const byEntityType = new Map<EntityType, Set<number>>();
  const byActor = new Map<string, Set<number>>();
  const byAction = new Map<AuditAction, Set<number>>();
  const eventIdSet = new Set<string>();

  sorted.forEach((ev, idx) => {
    eventIdSet.add(ev.eventId);
    addToIndex(byEntityType, ev.entityType, idx);
    addToIndex(byActor, ev.actor, idx);
    addToIndex(byAction, ev.action, idx);
  });

  return {
    events: sorted,
    byEntityType,
    byActor,
    byAction,
    eventIdSet,
  };
}

function parseDateBoundaryMs(
  dateStr: string | undefined,
  endOfDay: boolean
): number | null {
  if (!dateStr || dateStr.trim() === '') return null;
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const suffix = endOfDay ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
    const ms = Date.parse(`${trimmed}${suffix}`);
    return Number.isNaN(ms) ? null : ms;
  }
  const ms = Date.parse(trimmed);
  return Number.isNaN(ms) ? null : ms;
}

function intersectSets(sets: Set<number>[]): Set<number> | null {
  if (sets.length === 0) return null;
  // Start with smallest set for efficiency
  const ordered = [...sets].sort((a, b) => a.size - b.size);
  const smallest = ordered[0]!;
  const result = new Set<number>();
  for (const idx of smallest) {
    let inAll = true;
    for (let i = 1; i < ordered.length; i++) {
      if (!ordered[i]!.has(idx)) {
        inAll = false;
        break;
      }
    }
    if (inAll) {
      result.add(idx);
    }
  }
  return result;
}

export function queryAuditEvents(
  index: AuditIndex,
  criteria: AuditFilterCriteria
): AuditEvent[] {
  const facetSets: Set<number>[] = [];

  if (criteria.entityType && criteria.entityType !== 'ALL') {
    const set = index.byEntityType.get(criteria.entityType);
    if (!set || set.size === 0) return [];
    facetSets.push(set);
  }

  if (criteria.actor && criteria.actor !== 'ALL') {
    const set = index.byActor.get(criteria.actor);
    if (!set || set.size === 0) return [];
    facetSets.push(set);
  }

  if (criteria.action && criteria.action !== 'ALL') {
    const set = index.byAction.get(criteria.action);
    if (!set || set.size === 0) return [];
    facetSets.push(set);
  }

  const candidateIndices = intersectSets(facetSets);
  const fromMs = parseDateBoundaryMs(criteria.dateFrom, false);
  const toMs = parseDateBoundaryMs(criteria.dateTo, true);
  const keyword = criteria.keyword?.trim().toLowerCase() ?? '';

  const matchesDateAndKeyword = (ev: AuditEvent): boolean => {
    if (fromMs !== null && ev.occurredAtMs < fromMs) return false;
    if (toMs !== null && ev.occurredAtMs > toMs) return false;
    if (keyword.length === 0) return true;

    const haystack = [
      ev.eventId,
      ev.actor,
      ev.action,
      ev.entityType,
      ev.entityId,
      ev.changedFields.join(' '),
      ev.changeSummary,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(keyword);
  };

  // Preserve newest-first order from index.events
  const indices = candidateIndices
    ? [...candidateIndices].sort((a, b) => a - b)
    : index.events.map((_, i) => i);

  const results: AuditEvent[] = [];
  for (const idx of indices) {
    const ev = index.events[idx]!;
    if (matchesDateAndKeyword(ev)) {
      results.push(ev);
    }
  }
  return results;
}

export function getFacetOptions(index: AuditIndex): {
  entityTypes: EntityType[];
  actors: string[];
  actions: AuditAction[];
} {
  return {
    entityTypes: Array.from(index.byEntityType.keys()).sort(),
    actors: Array.from(index.byActor.keys()).sort(),
    actions: Array.from(index.byAction.keys()).sort(),
  };
}
