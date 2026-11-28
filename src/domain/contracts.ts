export const ALLOWED_ENTITY_TYPES = [
  'INVOICE',
  'PAYMENT',
  'LEDGER_ENTRY',
  'RECONCILIATION',
  'VENDOR_ACCOUNT',
] as const;

export type EntityType = (typeof ALLOWED_ENTITY_TYPES)[number];

export const ALLOWED_AUDIT_ACTIONS = [
  'CREATE',
  'UPDATE',
  'APPROVE',
  'REJECT',
  'VOID',
  'RECONCILE',
] as const;

export type AuditAction = (typeof ALLOWED_AUDIT_ACTIONS)[number];

export const ALLOWED_EXPORT_FIELDS = [
  'eventId',
  'occurredAt',
  'displayTimestamp',
  'displayTimezone',
  'sourceOccurredAt',
  'sourceTimezone',
  'actor',
  'action',
  'entityType',
  'entityId',
  'changedFields',
  'changeSummary',
] as const;

export type ExportableField = (typeof ALLOWED_EXPORT_FIELDS)[number];

export const SUPPORTED_TEMPLATE_SCHEMA_VERSION = '1.0' as const;

export const REQUIRED_TEMPLATE_FIELDS = [
  'eventId',
  'occurredAt',
  'actor',
  'action',
  'entityType',
  'entityId',
  'changedFields',
] as const;

export interface AuditEvent {
  eventId: string;
  occurredAt: string;
  occurredAtMs: number;
  displayTimestamp: string;
  displayTimezone: string;
  sourceOccurredAt: string;
  sourceTimezone: string;
  actor: string;
  action: AuditAction;
  entityType: EntityType;
  entityId: string;
  changedFields: string[];
  changeSummary: string;
}

export interface SourceAuditRecord {
  eventId?: unknown;
  event_id?: unknown;
  id?: unknown;
  occurredAt?: unknown;
  occurred_at?: unknown;
  timestamp?: unknown;
  sourceTimezone?: unknown;
  source_timezone?: unknown;
  actor?: unknown;
  actorId?: unknown;
  user?: unknown;
  action?: unknown;
  eventType?: unknown;
  entityType?: unknown;
  entity_type?: unknown;
  entityId?: unknown;
  entity_id?: unknown;
  changedFields?: unknown;
  changed_fields?: unknown;
  changeSummary?: unknown;
  summary?: unknown;
  /** Intentionally ignored/dropped at the normalizer boundary to prevent sensitive data leakage */
  before?: unknown;
  after?: unknown;
  payload?: unknown;
  amount?: unknown;
}

export interface NormalizationDiagnostic {
  index: number;
  eventId: string | null;
  reason: string;
}

export interface NormalizationResult {
  events: AuditEvent[];
  diagnostics: NormalizationDiagnostic[];
}

export interface AuditFilterCriteria {
  entityType?: EntityType | 'ALL';
  actor?: string | 'ALL';
  action?: AuditAction | 'ALL';
  dateFrom?: string;
  dateTo?: string;
  keyword?: string;
}

export type ExportFormat = 'csv' | 'json';

export interface ExportRequest {
  selectedFields: ExportableField[];
  format: ExportFormat;
}

export interface ExportOutput {
  format: ExportFormat;
  filename: string;
  mimeType: string;
  headers: ExportableField[];
  rowCount: number;
  content: string;
}

export interface TemplateEnvelope {
  schemaVersion: string;
  declaredFields: string[];
  records: Record<string, unknown>[];
}

export type ImportPreviewStatus = 'valid' | 'duplicate' | 'conflict' | 'invalid';
export type ImportProposedAction = 'import' | 'skip' | 'reject';

export interface ImportPreviewRow {
  rowNumber: number;
  eventId: string | null;
  occurredAt: string | null;
  actor: string | null;
  action: string | null;
  entityType: string | null;
  entityId: string | null;
  changedFields: string[];
  status: ImportPreviewStatus;
  proposedAction: ImportProposedAction;
  errors: string[];
  conflictReference?: string;
  normalizedEvent?: AuditEvent;
}

export interface ImportPreviewResult {
  schemaVersion: string | null;
  format: 'json' | 'csv';
  isTemplateValid: boolean;
  templateErrors: string[];
  totalRows: number;
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
  conflictCount: number;
  rows: ImportPreviewRow[];
}

export type ImportOutcomeStatus =
  | 'imported'
  | 'skipped'
  | 'duplicate'
  | 'conflict'
  | 'invalid';

export interface ImportRowOutcome {
  rowNumber: number;
  eventId: string | null;
  status: ImportOutcomeStatus;
  errors: string[];
  conflictReference?: string;
  message: string;
}

export interface ImportTotals {
  total: number;
  imported: number;
  skipped: number;
  duplicate: number;
  conflict: number;
  invalid: number;
}

export interface ImportResult {
  runId: string;
  executedAt: string;
  mode: 'dry-run' | 'simulated-apply';
  status: 'completed' | 'partial' | 'failed';
  totals: ImportTotals;
  outcomes: ImportRowOutcome[];
  diagnosticMessage?: string;
}

export interface SafeLogEntry {
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  category: 'SOURCE' | 'NORMALIZER' | 'EXPORT' | 'IMPORT' | 'APPLY';
  message: string;
  metadata?: Record<string, string | number | boolean>;
}
