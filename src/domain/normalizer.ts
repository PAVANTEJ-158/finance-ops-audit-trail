import {
  ALLOWED_AUDIT_ACTIONS,
  ALLOWED_ENTITY_TYPES,
  type AuditAction,
  type AuditEvent,
  type EntityType,
  type NormalizationDiagnostic,
  type NormalizationResult,
  type SourceAuditRecord,
} from './contracts.ts';

export const AVAILABLE_DISPLAY_TIMEZONES = [
  'UTC',
  'America/New_York',
  'Europe/London',
  'Asia/Kolkata',
  'Asia/Tokyo',
] as const;

const ISO_TIMESTAMP_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:?\d{2})$/;

const INVALID_TIMESTAMP = {
  valid: false,
  epochMs: NaN,
  isoUtc: '',
  inferredTimezone: '',
} as const;

export function parseStrictIsoTimestamp(raw: unknown): {
  valid: boolean;
  epochMs: number;
  isoUtc: string;
  inferredTimezone: string;
} {
  if (typeof raw !== 'string') {
    return INVALID_TIMESTAMP;
  }
  const trimmed = raw.trim();
  if (!ISO_TIMESTAMP_REGEX.test(trimmed)) {
    return INVALID_TIMESTAMP;
  }
  const epochMs = Date.parse(trimmed);
  if (Number.isNaN(epochMs)) {
    return INVALID_TIMESTAMP;
  }
  // Check calendar rollover (e.g. 2026-02-30)
  const datePart = trimmed.slice(0, 10);
  const [y, m, d] = datePart.split('-').map(Number);
  const check = new Date(Date.UTC(y!, m! - 1, d!));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() + 1 !== m ||
    check.getUTCDate() !== d
  ) {
    return INVALID_TIMESTAMP;
  }

  let inferredTimezone = 'UTC';
  if (!trimmed.endsWith('Z')) {
    const match = trimmed.match(/([+-]\d{2}:?\d{2})$/);
    if (match?.[1]) {
      inferredTimezone = `UTC${match[1]}`;
    }
  }

  return {
    valid: true,
    epochMs,
    isoUtc: new Date(epochMs).toISOString(),
    inferredTimezone,
  };
}

export function formatTimestampInTimezone(
  epochMs: number,
  timeZone: string
): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(new Date(epochMs));
    const lookup: Record<string, string> = {};
    for (const part of parts) {
      if (part.type !== 'literal') {
        lookup[part.type] = part.value;
      }
    }
    const hour = lookup['hour'] === '24' ? '00' : lookup['hour'];
    return `${lookup['year']}-${lookup['month']}-${lookup['day']} ${hour}:${lookup['minute']}:${lookup['second']}`;
  } catch {
    return new Date(epochMs).toISOString().replace('T', ' ').slice(0, 19);
  }
}

export function normalizeChangedFields(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter((item) => item.length > 0);
  }
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  return [];
}

function pickNonEmptyString(...candidates: unknown[]): string | null {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return null;
}

export function isAllowedEntityType(val: string): val is EntityType {
  return (ALLOWED_ENTITY_TYPES as readonly string[]).includes(val);
}

export function isAllowedAuditAction(val: string): val is AuditAction {
  return (ALLOWED_AUDIT_ACTIONS as readonly string[]).includes(val);
}

export function normalizeSourceRecord(
  record: SourceAuditRecord,
  displayTimezone = 'UTC'
): { event: AuditEvent | null; error?: string } {
  const eventId = pickNonEmptyString(
    record.eventId,
    record.event_id,
    record.id
  );
  if (!eventId) {
    return { event: null, error: 'Missing required eventId' };
  }

  const rawTimestamp = pickNonEmptyString(
    record.occurredAt,
    record.occurred_at,
    record.timestamp
  );
  if (!rawTimestamp) {
    return { event: null, error: 'Missing required occurredAt timestamp' };
  }

  const parsedTime = parseStrictIsoTimestamp(rawTimestamp);
  if (!parsedTime.valid) {
    return { event: null, error: 'Invalid ISO-8601 occurredAt timestamp' };
  }

  const actor = pickNonEmptyString(record.actor, record.actorId, record.user);
  if (!actor) {
    return { event: null, error: 'Missing required actor' };
  }

  const rawAction = pickNonEmptyString(record.action, record.eventType);
  if (!rawAction || !isAllowedAuditAction(rawAction.toUpperCase())) {
    return { event: null, error: 'Unsupported or missing action' };
  }
  const action = rawAction.toUpperCase() as AuditAction;

  const rawEntityType = pickNonEmptyString(
    record.entityType,
    record.entity_type
  );
  if (!rawEntityType || !isAllowedEntityType(rawEntityType.toUpperCase())) {
    return { event: null, error: 'Unsupported or missing entityType' };
  }
  const entityType = rawEntityType.toUpperCase() as EntityType;

  const entityId = pickNonEmptyString(record.entityId, record.entity_id);
  if (!entityId) {
    return { event: null, error: 'Missing required entityId' };
  }

  const changedFields = normalizeChangedFields(
    record.changedFields ?? record.changed_fields
  );
  if (changedFields.length === 0) {
    return { event: null, error: 'changedFields must contain at least one field' };
  }

  const sourceTimezone =
    pickNonEmptyString(record.sourceTimezone, record.source_timezone) ??
    parsedTime.inferredTimezone;

  const changeSummary =
    pickNonEmptyString(record.changeSummary, record.summary) ??
    `${action} ${entityType} ${entityId} (${changedFields.join(', ')})`;

  return {
    event: {
      eventId,
      occurredAt: parsedTime.isoUtc,
      occurredAtMs: parsedTime.epochMs,
      displayTimestamp: formatTimestampInTimezone(
        parsedTime.epochMs,
        displayTimezone
      ),
      displayTimezone,
      sourceOccurredAt: rawTimestamp,
      sourceTimezone,
      actor,
      action,
      entityType,
      entityId,
      changedFields,
      changeSummary,
    },
  };
}

export function normalizeSourceRecords(
  records: SourceAuditRecord[],
  displayTimezone = 'UTC'
): NormalizationResult {
  const events: AuditEvent[] = [];
  const diagnostics: NormalizationDiagnostic[] = [];

  records.forEach((rec, index) => {
    if (!rec || typeof rec !== 'object') {
      diagnostics.push({
        index,
        eventId: null,
        reason: 'Source record is null or not an object',
      });
      return;
    }
    const { event, error } = normalizeSourceRecord(rec, displayTimezone);
    if (event) {
      events.push(event);
    } else {
      const candidateId = pickNonEmptyString(
        rec.eventId,
        rec.event_id,
        rec.id
      );
      diagnostics.push({
        index,
        eventId: candidateId,
        reason: error ?? 'Unknown normalization failure',
      });
    }
  });

  return { events, diagnostics };
}

export function formatEnumLabel(value: string): string {
  return value
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function reformatEventsForTimezone(
  events: AuditEvent[],
  displayTimezone: string
): AuditEvent[] {
  return events.map((ev) => ({
    ...ev,
    displayTimezone,
    displayTimestamp: formatTimestampInTimezone(ev.occurredAtMs, displayTimezone),
  }));
}
