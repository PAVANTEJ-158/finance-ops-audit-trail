import type {
  ImportPreviewResult,
  ImportPreviewRow,
  ImportResult,
  ImportRowOutcome,
  ImportTotals,
  SafeLogEntry,
} from './contracts.ts';

const FORBIDDEN_METADATA_KEYS = new Set([
  'before',
  'after',
  'payload',
  'rawpayload',
  'secret',
  'token',
  'password',
  'apikey',
  'authorization',
  'amount',
  'accountnumber',
  'bankaccount',
  'ssn',
  'taxid',
]);

/**
 * Sanitizes metadata to ensure no raw financial details, secrets,
 * or before/after payloads are ever recorded in application logs (OWASP Logging).
 */
export function sanitizeLogMetadata(
  metadata?: Record<string, unknown>
): Record<string, string | number | boolean> | undefined {
  if (!metadata) return undefined;
  const safe: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(metadata)) {
    const normalizedKey = key.toLowerCase().replace(/[_-]/g, '');
    if (FORBIDDEN_METADATA_KEYS.has(normalizedKey)) {
      continue;
    }
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      safe[key] = value;
    }
  }
  return Object.keys(safe).length > 0 ? safe : undefined;
}

export class OutcomeLogger {
  private logs: SafeLogEntry[] = [];

  record(
    level: SafeLogEntry['level'],
    category: SafeLogEntry['category'],
    message: string,
    metadata?: Record<string, unknown>
  ): SafeLogEntry {
    const entry: SafeLogEntry = {
      timestamp: new Date().toISOString(),
      level,
      category,
      message,
      metadata: sanitizeLogMetadata(metadata),
    };
    this.logs.push(entry);
    return entry;
  }

  getLogs(): readonly SafeLogEntry[] {
    return this.logs;
  }

  clear(): void {
    this.logs = [];
  }
}

export function buildImportResultFromOutcomes(params: {
  runId: string;
  mode: ImportResult['mode'];
  status: ImportResult['status'];
  outcomes: ImportRowOutcome[];
  diagnosticMessage?: string;
}): ImportResult {
  const totals: ImportTotals = {
    total: params.outcomes.length,
    imported: 0,
    skipped: 0,
    duplicate: 0,
    conflict: 0,
    invalid: 0,
  };

  for (const outcome of params.outcomes) {
    totals[outcome.status] += 1;
  }

  return {
    runId: params.runId,
    executedAt: new Date().toISOString(),
    mode: params.mode,
    status: params.status,
    totals,
    outcomes: params.outcomes,
    diagnosticMessage: params.diagnosticMessage,
  };
}

/**
 * Maps a preview row into an ImportRowOutcome, preserving skip/reject reasons
 * for duplicate, conflict, and invalid rows across all apply paths.
 */
export function outcomeForPreviewRow(
  row: ImportPreviewRow,
  validResult: { status: 'imported' | 'skipped'; message: string }
): ImportRowOutcome {
  if (row.status === 'duplicate') {
    return {
      rowNumber: row.rowNumber,
      eventId: row.eventId,
      status: 'duplicate',
      errors: row.errors,
      conflictReference: row.conflictReference,
      message: 'Skipped: intra-file duplicate',
    };
  }
  if (row.status === 'conflict') {
    return {
      rowNumber: row.rowNumber,
      eventId: row.eventId,
      status: 'conflict',
      errors: row.errors,
      conflictReference: row.conflictReference,
      message: 'Skipped: existing record conflict',
    };
  }
  if (row.status === 'invalid') {
    return {
      rowNumber: row.rowNumber,
      eventId: row.eventId,
      status: 'invalid',
      errors: row.errors,
      message: 'Rejected: validation error',
    };
  }
  return {
    rowNumber: row.rowNumber,
    eventId: row.eventId,
    status: validResult.status,
    errors: [],
    message: validResult.message,
  };
}

export function createFailedApplyResult(
  runId: string,
  preview: ImportPreviewResult,
  diagnosticMessage: string
): ImportResult {
  const outcomes = preview.rows.map((row) =>
    outcomeForPreviewRow(row, {
      status: 'skipped',
      message: 'Not applied: apply step halted due to endpoint/permission error',
    })
  );

  return buildImportResultFromOutcomes({
    runId,
    mode: 'simulated-apply',
    status: 'failed',
    outcomes,
    diagnosticMessage,
  });
}
