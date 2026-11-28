import {
  ALLOWED_AUDIT_ACTIONS,
  ALLOWED_ENTITY_TYPES,
  REQUIRED_TEMPLATE_FIELDS,
  SUPPORTED_TEMPLATE_SCHEMA_VERSION,
  type AuditEvent,
  type ImportPreviewResult,
  type ImportPreviewRow,
  type ImportResult,
  type ImportRowOutcome,
} from './contracts.ts';
import {
  isAllowedAuditAction,
  isAllowedEntityType,
  normalizeChangedFields,
  normalizeSourceRecord,
  parseStrictIsoTimestamp,
} from './normalizer.ts';
import {
  buildImportResultFromOutcomes,
  createFailedApplyResult,
  outcomeForPreviewRow,
  type OutcomeLogger,
} from './outcomeLogger.ts';
import type { AuditSourceAdapter } from './sourceAdapter.ts';

export interface ParsedCsvResult {
  headers: string[];
  rows: Record<string, string>[];
  errors: string[];
}

/**
 * RFC 4180-compliant UTF-8 CSV parser supporting quoted fields, escaped quotes (""),
 * embedded commas, and embedded newlines.
 */
export function parseCsvContent(rawCsv: string): ParsedCsvResult {
  const clean = rawCsv.replace(/^\uFEFF/, '').trim();
  if (clean.length === 0) {
    return { headers: [], rows: [], errors: ['CSV file is empty.'] };
  }

  const matrix: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!;
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentCell);
        currentCell = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentCell);
        matrix.push(currentRow);
        currentRow = [];
        currentCell = '';
        i += 1;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentCell);
        matrix.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += ch;
      }
    }
  }

  if (inQuotes) {
    return {
      headers: [],
      rows: [],
      errors: ['Malformed CSV: unclosed quoted field.'],
    };
  }

  currentRow.push(currentCell);
  if (currentRow.some((cell) => cell.length > 0)) {
    matrix.push(currentRow);
  }

  if (matrix.length === 0) {
    return { headers: [], rows: [], errors: ['CSV contains no header row.'] };
  }

  const headers = matrix[0]!.map((h) => h.trim());
  const rows: Record<string, string>[] = [];
  const errors: string[] = [];

  for (let r = 1; r < matrix.length; r++) {
    const rawRow = matrix[r]!;
    if (rawRow.length === 1 && rawRow[0]!.trim() === '') {
      continue;
    }
    const dataRowNumber = rows.length + 1;
    if (rawRow.length !== headers.length) {
      errors.push(
        `Row ${dataRowNumber}: column count (${rawRow.length}) does not match header count (${headers.length}).`
      );
    }
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      obj[header] = (rawRow[idx] ?? '').trim();
    });
    rows.push(obj);
  }

  return { headers, rows, errors };
}

function readText(raw: Record<string, unknown>, key: string): string | null {
  const val = raw[key];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

function rejectedTemplate(
  format: 'json' | 'csv',
  schemaVersion: string | null,
  templateErrors: string[]
): ImportPreviewResult {
  return {
    schemaVersion,
    format,
    isTemplateValid: false,
    templateErrors,
    totalRows: 0,
    validCount: 0,
    invalidCount: 0,
    duplicateCount: 0,
    conflictCount: 0,
    rows: [],
  };
}

function validateRowFields(
  raw: Record<string, unknown>,
  displayTimezone: string
): {
  errors: string[];
  eventId: string | null;
  occurredAt: string | null;
  actor: string | null;
  action: string | null;
  entityType: string | null;
  entityId: string | null;
  changedFields: string[];
  normalizedEvent?: AuditEvent;
} {
  const errors: string[] = [];

  const eventId = readText(raw, 'eventId');
  if (!eventId) {
    errors.push('Missing required field: eventId');
  }

  const occurredAt = readText(raw, 'occurredAt');
  if (!occurredAt) {
    errors.push('Missing required field: occurredAt');
  } else if (!parseStrictIsoTimestamp(occurredAt).valid) {
    errors.push('Invalid occurredAt timestamp (expected ISO-8601 with timezone)');
  }

  const actor = readText(raw, 'actor');
  if (!actor) {
    errors.push('Missing required field: actor');
  }

  const rawAction = readText(raw, 'action')?.toUpperCase() ?? null;
  if (!rawAction) {
    errors.push('Missing required field: action');
  } else if (!isAllowedAuditAction(rawAction)) {
    errors.push(
      `Invalid action "${rawAction}". Allowed: ${ALLOWED_AUDIT_ACTIONS.join(', ')}`
    );
  }

  const rawEntityType = readText(raw, 'entityType')?.toUpperCase() ?? null;
  if (!rawEntityType) {
    errors.push('Missing required field: entityType');
  } else if (!isAllowedEntityType(rawEntityType)) {
    errors.push(
      `Invalid entityType "${rawEntityType}". Allowed: ${ALLOWED_ENTITY_TYPES.join(', ')}`
    );
  }

  const entityId = readText(raw, 'entityId');
  if (!entityId) {
    errors.push('Missing required field: entityId');
  }

  const changedFields = normalizeChangedFields(raw['changedFields']);
  if (changedFields.length === 0) {
    errors.push('changedFields must contain at least one field name');
  }

  // Validation above collects all per-field errors for preview; normalizeSourceRecord builds the display-formatted AuditEvent.
  let normalizedEvent: AuditEvent | undefined;
  if (errors.length === 0) {
    const res = normalizeSourceRecord(
      {
        eventId,
        occurredAt,
        actor,
        action: rawAction,
        entityType: rawEntityType,
        entityId,
        changedFields,
        changeSummary:
          typeof raw['changeSummary'] === 'string'
            ? raw['changeSummary']
            : undefined,
      },
      displayTimezone
    );
    if (res.event) {
      normalizedEvent = res.event;
    } else if (res.error) {
      errors.push(res.error);
    }
  }

  return {
    errors,
    eventId,
    occurredAt,
    actor,
    action: rawAction,
    entityType: rawEntityType,
    entityId,
    changedFields,
    normalizedEvent,
  };
}

export interface PreviewTemplateParams {
  content: string;
  format: 'json' | 'csv';
  existingEventIds: ReadonlySet<string>;
  displayTimezone?: string;
}

/**
 * Read-only Import Preview.
 * Parses, validates, and flags intra-file duplicates and existing-record conflicts
 * BEFORE any write or state mutation occurs.
 */
export function previewTemplateImport(
  params: PreviewTemplateParams
): ImportPreviewResult {
  const displayTimezone = params.displayTimezone ?? 'UTC';
  const templateErrors: string[] = [];
  let schemaVersion: string | null = null;
  let rawRecords: Record<string, unknown>[] = [];

  if (params.format === 'json') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(params.content);
    } catch {
      return rejectedTemplate('json', null, [
        'Malformed JSON: unable to parse template file.',
      ]);
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return rejectedTemplate('json', null, [
        'JSON template root must be an object envelope.',
      ]);
    }

    const envelope = parsed as Record<string, unknown>;
    if (typeof envelope['schemaVersion'] !== 'string') {
      templateErrors.push('Missing required "schemaVersion" string.');
    } else {
      schemaVersion = envelope['schemaVersion'];
      if (schemaVersion !== SUPPORTED_TEMPLATE_SCHEMA_VERSION) {
        templateErrors.push(
          `Unsupported schemaVersion "${schemaVersion}". Expected "${SUPPORTED_TEMPLATE_SCHEMA_VERSION}".`
        );
      }
    }

    if (!Array.isArray(envelope['declaredFields'])) {
      templateErrors.push('Missing required "declaredFields" array.');
    } else {
      const declared = envelope['declaredFields'].map(String);
      for (const reqField of REQUIRED_TEMPLATE_FIELDS) {
        if (!declared.includes(reqField)) {
          templateErrors.push(
            `declaredFields is missing required field "${reqField}".`
          );
        }
      }
    }

    if (!Array.isArray(envelope['records'])) {
      templateErrors.push('Missing required "records" array.');
    } else {
      rawRecords = envelope['records'].map((r) =>
        r && typeof r === 'object' && !Array.isArray(r)
          ? (r as Record<string, unknown>)
          : {}
      );
    }
  } else {
    schemaVersion = SUPPORTED_TEMPLATE_SCHEMA_VERSION;
    const csv = parseCsvContent(params.content);
    if (csv.errors.length > 0) {
      templateErrors.push(...csv.errors);
    }
    for (const reqField of REQUIRED_TEMPLATE_FIELDS) {
      if (!csv.headers.includes(reqField)) {
        templateErrors.push(
          `CSV header row is missing required column "${reqField}".`
        );
      }
    }
    rawRecords = csv.rows;
  }

  if (templateErrors.length > 0) {
    return rejectedTemplate(params.format, schemaVersion, templateErrors);
  }

  const seenInFile = new Map<string, number>();
  const previewRows: ImportPreviewRow[] = rawRecords.map((raw, idx) => {
    const rowNumber = idx + 1;
    const validated = validateRowFields(raw, displayTimezone);
    const baseRow = {
      rowNumber,
      eventId: validated.eventId,
      occurredAt: validated.occurredAt,
      actor: validated.actor,
      action: validated.action,
      entityType: validated.entityType,
      entityId: validated.entityId,
      changedFields: validated.changedFields,
    };

    if (validated.errors.length > 0) {
      return {
        ...baseRow,
        status: 'invalid',
        proposedAction: 'reject',
        errors: validated.errors,
      };
    }

    const eventId = validated.eventId!;
    const firstSeenRow = seenInFile.get(eventId);
    if (firstSeenRow !== undefined) {
      return {
        ...baseRow,
        eventId,
        status: 'duplicate',
        proposedAction: 'skip',
        errors: [
          `Duplicate eventId "${eventId}" already appears in row ${firstSeenRow}.`,
        ],
        conflictReference: `Row ${firstSeenRow} (${eventId})`,
      };
    }

    seenInFile.set(eventId, rowNumber);

    if (params.existingEventIds.has(eventId)) {
      return {
        ...baseRow,
        eventId,
        status: 'conflict',
        proposedAction: 'skip',
        errors: [
          `Existing record conflict: "${eventId}" already exists in audit trail (default policy: skip).`,
        ],
        conflictReference: `Existing ${eventId}`,
      };
    }

    return {
      ...baseRow,
      eventId,
      status: 'valid',
      proposedAction: 'import',
      errors: [],
      normalizedEvent: validated.normalizedEvent,
    };
  });

  return {
    schemaVersion,
    format: params.format,
    isTemplateValid: true,
    templateErrors: [],
    totalRows: previewRows.length,
    validCount: previewRows.filter((r) => r.status === 'valid').length,
    invalidCount: previewRows.filter((r) => r.status === 'invalid').length,
    duplicateCount: previewRows.filter((r) => r.status === 'duplicate').length,
    conflictCount: previewRows.filter((r) => r.status === 'conflict').length,
    rows: previewRows,
  };
}

export interface ApplyTemplateParams {
  preview: ImportPreviewResult;
  adapter: AuditSourceAdapter;
  confirmed: boolean;
  logger: OutcomeLogger;
}

let importRunSequence = 0;

/**
 * Bounded Apply Step.
 * Enforces explicit user confirmation before any adapter write call.
 * Skips duplicates/conflicts by default and isolates endpoint/permission failures.
 */
export async function applyTemplateImport(
  params: ApplyTemplateParams
): Promise<{ result: ImportResult; importedEvents: AuditEvent[] }> {
  importRunSequence += 1;
  const runId = `IMP-${Date.now()}-${importRunSequence}`;

  if (!params.confirmed) {
    throw new Error(
      'Apply boundary violation: explicit user confirmation is required before applying template rows.'
    );
  }

  if (!params.preview.isTemplateValid) {
    params.logger.record('ERROR', 'APPLY', 'Rejected invalid template at apply boundary', {
      runId,
      format: params.preview.format,
    });
    return {
      result: buildImportResultFromOutcomes({
        runId,
        mode: 'simulated-apply',
        status: 'failed',
        outcomes: [],
        diagnosticMessage: params.preview.templateErrors.join(' '),
      }),
      importedEvents: [],
    };
  }

  const validEvents = params.preview.rows
    .filter((r) => r.status === 'valid' && r.normalizedEvent)
    .map((r) => r.normalizedEvent!);

  if (validEvents.length === 0) {
    const outcomes = params.preview.rows.map((row) =>
      outcomeForPreviewRow(row, {
        status: 'skipped',
        message: 'Skipped by apply handler',
      })
    );

    params.logger.record('INFO', 'APPLY', 'Apply completed with 0 valid rows', {
      runId,
      totalRows: params.preview.totalRows,
    });

    const hasNonImported = outcomes.some((o) => o.status !== 'imported');
    return {
      result: buildImportResultFromOutcomes({
        runId,
        mode: 'simulated-apply',
        status: hasNonImported ? 'partial' : 'completed',
        outcomes,
      }),
      importedEvents: [],
    };
  }

  try {
    const response = await params.adapter.applyConfirmedEvents(validEvents);
    if (!response.ok) {
      const diagnostic = `${response.errorCode ?? 'APPLY_ERROR'}: ${
        response.errorMessage ?? 'Apply endpoint rejected the write request.'
      }`;
      params.logger.record('ERROR', 'APPLY', 'Apply step halted by adapter error', {
        runId,
        errorCode: response.errorCode ?? 'APPLY_ERROR',
        attemptedCount: validEvents.length,
      });
      return {
        result: createFailedApplyResult(runId, params.preview, diagnostic),
        importedEvents: [],
      };
    }

    const appliedSet = new Set(response.appliedIds);
    const appliedEvents = validEvents.filter((e) => appliedSet.has(e.eventId));

    const outcomes: ImportRowOutcome[] = params.preview.rows.map((row) => {
      const wasApplied = Boolean(row.eventId && appliedSet.has(row.eventId));
      return outcomeForPreviewRow(row, {
        status: wasApplied ? 'imported' : 'skipped',
        message: wasApplied
          ? 'Imported via simulated dry-run apply'
          : 'Skipped by apply handler',
      });
    });

    const hasNonImported = outcomes.some((o) => o.status !== 'imported');
    const result = buildImportResultFromOutcomes({
      runId,
      mode: 'simulated-apply',
      status: hasNonImported ? 'partial' : 'completed',
      outcomes,
    });

    params.logger.record('INFO', 'APPLY', 'Template apply completed', {
      runId,
      imported: result.totals.imported,
      skipped: result.totals.skipped,
      duplicate: result.totals.duplicate,
      conflict: result.totals.conflict,
      invalid: result.totals.invalid,
    });

    return { result, importedEvents: appliedEvents };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unexpected apply endpoint failure.';
    params.logger.record('ERROR', 'APPLY', 'Apply threw unexpected error', {
      runId,
    });
    return {
      result: createFailedApplyResult(runId, params.preview, message),
      importedEvents: [],
    };
  }
}
