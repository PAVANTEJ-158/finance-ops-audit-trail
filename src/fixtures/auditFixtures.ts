import {
  ALLOWED_AUDIT_ACTIONS,
  ALLOWED_ENTITY_TYPES,
  type SourceAuditRecord,
} from '../domain/contracts.ts';

const ACTORS = [
  'a.sharma@finops.internal',
  'm.chen@finops.internal',
  'r.patel@finops.internal',
  's.okafor@finops.internal',
  'l.dubois@finops.internal',
  'system.reconciler@finops.internal',
] as const;

const CHANGED_FIELDS_BY_ENTITY: Record<string, string[][]> = {
  INVOICE: [
    ['status', 'dueDate'],
    ['approvalState', 'costCenter'],
    ['taxCode', 'status'],
    ['glAccount'],
  ],
  PAYMENT: [
    ['settlementStatus', 'batchRef'],
    ['approvalState', 'paymentMethod'],
    ['clearingDate'],
  ],
  LEDGER_ENTRY: [
    ['postingPeriod', 'reconciledFlag'],
    ['costCenter', 'departmentCode'],
    ['journalStatus'],
  ],
  RECONCILIATION: [
    ['matchStatus', 'varianceFlag'],
    ['signOffState', 'reviewedPeriod'],
    ['exceptionCode'],
  ],
  VENDOR_ACCOUNT: [
    ['bankVerificationStatus', 'taxIdStatus'],
    ['paymentTerms', 'accountState'],
    ['remittanceEmail'],
  ],
};

const SOURCE_OFFSETS = ['Z', '+05:30', '-05:00', '+01:00', '-08:00'] as const;

/**
 * Generates a deterministic synthetic dataset of raw source audit records
 * spanning multiple source variants (camelCase / snake_case) and timezone offsets.
 * Intentionally omits raw financial amounts or secrets.
 */
export function generateSyntheticSourceRecords(count = 1000): SourceAuditRecord[] {
  const baseEpochMs = Date.UTC(2026, 9, 15, 12, 0, 0); // 2026-10-15T12:00:00Z
  const records: SourceAuditRecord[] = [];

  for (let i = 0; i < count; i++) {
    const seq = count - i;
    const eventId = `EVT-${String(seq).padStart(5, '0')}`;
    const entityType = ALLOWED_ENTITY_TYPES[i % ALLOWED_ENTITY_TYPES.length]!;
    const action = ALLOWED_AUDIT_ACTIONS[(i * 3 + 1) % ALLOWED_AUDIT_ACTIONS.length]!;
    const actor = ACTORS[(i * 7 + 2) % ACTORS.length]!;
    const entityNum = 1000 + ((i * 13) % 250);
    const entityPrefix = entityType.slice(0, 3);
    const entityId = `${entityPrefix}-${entityNum}`;

    const fieldVariants = CHANGED_FIELDS_BY_ENTITY[entityType]!;
    const changedFields = fieldVariants[i % fieldVariants.length]!;

    // Spread events over ~30 days (roughly 43 minutes apart)
    const eventMs = baseEpochMs - i * 43 * 60 * 1000;
    const offset = SOURCE_OFFSETS[i % SOURCE_OFFSETS.length]!;
    const sourceTimestamp = formatWithOffset(eventMs, offset);

    // Mix source shapes to exercise normalizer boundary
    if (i % 3 === 0) {
      records.push({
        event_id: eventId,
        occurred_at: sourceTimestamp,
        source_timezone: offset === 'Z' ? 'UTC' : `UTC${offset}`,
        user: actor,
        eventType: action,
        entity_type: entityType,
        entity_id: entityId,
        changed_fields: changedFields,
        summary: `${action} on ${entityType} ${entityId} (${changedFields.join(', ')})`,
        // Simulate sensitive source fields that normalizer MUST strip
        before: { internalAmount: 99999.99 },
        after: { internalAmount: 100000.0 },
      });
    } else if (i % 3 === 1) {
      records.push({
        id: eventId,
        timestamp: sourceTimestamp,
        actorId: actor,
        action,
        entityType,
        entityId,
        changedFields,
        changeSummary: `${action} on ${entityType} ${entityId}`,
      });
    } else {
      records.push({
        eventId,
        occurredAt: sourceTimestamp,
        sourceTimezone: offset === 'Z' ? 'UTC' : `UTC${offset}`,
        actor,
        action,
        entityType,
        entityId,
        changedFields: changedFields.join(','),
        changeSummary: `${action} updated ${changedFields.join(', ')}`,
      });
    }
  }

  return records;
}

function formatWithOffset(epochMs: number, offset: string): string {
  if (offset === 'Z') {
    return new Date(epochMs).toISOString();
  }
  const sign = offset[0] === '-' ? -1 : 1;
  const [hhStr, mmStr] = offset.slice(1).split(':');
  const offsetMinutes = sign * (Number(hhStr) * 60 + Number(mmStr));
  const shifted = new Date(epochMs + offsetMinutes * 60 * 1000);
  const yyyy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const min = String(shifted.getUTCMinutes()).padStart(2, '0');
  const ss = String(shifted.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}${offset}`;
}

export const SAMPLE_TEMPLATES = {
  validJson: JSON.stringify(
    {
      schemaVersion: '1.0',
      declaredFields: [
        'eventId',
        'occurredAt',
        'actor',
        'action',
        'entityType',
        'entityId',
        'changedFields',
        'changeSummary',
      ],
      records: [
        {
          eventId: 'EVT-90001',
          occurredAt: '2026-10-16T09:15:00Z',
          actor: 'a.sharma@finops.internal',
          action: 'APPROVE',
          entityType: 'INVOICE',
          entityId: 'INV-4401',
          changedFields: ['approvalState', 'status'],
          changeSummary: 'Invoice approval state updated',
        },
        {
          eventId: 'EVT-90002',
          occurredAt: '2026-10-16T10:30:00+05:30',
          actor: 'm.chen@finops.internal',
          action: 'RECONCILE',
          entityType: 'RECONCILIATION',
          entityId: 'REC-8812',
          changedFields: ['matchStatus'],
          changeSummary: 'Period reconciliation matched',
        },
      ],
    },
    null,
    2
  ),
  mixedCsv: [
    'eventId,occurredAt,actor,action,entityType,entityId,changedFields,changeSummary',
    'EVT-91001,2026-10-16T08:00:00Z,a.sharma@finops.internal,APPROVE,INVOICE,INV-5010,"status,approvalState",Approved invoice batch',
    'EVT-01000,2026-10-15T12:00:00Z,r.patel@finops.internal,UPDATE,PAYMENT,PAY-1000,settlementStatus,Conflicts with existing EVT-01000',
    'EVT-91001,2026-10-16T08:05:00Z,a.sharma@finops.internal,APPROVE,INVOICE,INV-5010,status,Duplicate of row 1 in file',
    'EVT-91002,not-a-timestamp,,BAD_ACTION,UNKNOWN_ENTITY,ENT-999,,Invalid timestamp + missing actor + bad enums',
    'EVT-91003,2026-10-16T11:45:00-05:00,s.okafor@finops.internal,CREATE,VENDOR_ACCOUNT,VEN-3021,"bankVerificationStatus,accountState",New vendor verified',
  ].join('\n'),
  mixedJson: JSON.stringify(
    {
      schemaVersion: '1.0',
      declaredFields: [
        'eventId',
        'occurredAt',
        'actor',
        'action',
        'entityType',
        'entityId',
        'changedFields',
        'changeSummary',
      ],
      records: [
        {
          eventId: 'EVT-92001',
          occurredAt: '2026-10-16T12:00:00Z',
          actor: 'l.dubois@finops.internal',
          action: 'UPDATE',
          entityType: 'LEDGER_ENTRY',
          entityId: 'LED-2040',
          changedFields: ['postingPeriod'],
          changeSummary: 'Valid ledger posting update',
        },
        {
          eventId: 'EVT-01000',
          occurredAt: '2026-10-15T12:00:00Z',
          actor: 'm.chen@finops.internal',
          action: 'APPROVE',
          entityType: 'INVOICE',
          entityId: 'INV-1000',
          changedFields: ['status'],
          changeSummary: 'Existing record conflict',
        },
        {
          eventId: 'EVT-92001',
          occurredAt: '2026-10-16T12:05:00Z',
          actor: 'l.dubois@finops.internal',
          action: 'UPDATE',
          entityType: 'LEDGER_ENTRY',
          entityId: 'LED-2040',
          changedFields: ['postingPeriod'],
          changeSummary: 'Intra-file duplicate',
        },
        {
          eventId: '',
          occurredAt: 'invalid-date',
          actor: 'm.chen@finops.internal',
          action: 'VOID',
          entityType: 'PAYMENT',
          entityId: 'PAY-999',
          changedFields: [],
        },
      ],
    },
    null,
    2
  ),
  malformedJson: '{ "schemaVersion": "1.0", "records": [ { broken json ',
  unsupportedVersionJson: JSON.stringify(
    {
      schemaVersion: '2.0',
      declaredFields: ['eventId'],
      records: [],
    },
    null,
    2
  ),
} as const;
