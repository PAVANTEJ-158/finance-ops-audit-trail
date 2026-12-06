export type RecordType =
  | 'Invoice'
  | 'Payment'
  | 'Expense'
  | 'Account'
  | 'Transaction'
  | 'Vendor'
  | 'Purchase Order';

export type AuditAction =
  | 'Created'
  | 'Updated'
  | 'Approved'
  | 'Rejected'
  | 'Deleted';

export interface FieldChange {
  field: string;
  before?: string | null;
  after?: string | null;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  user: string;
  action: AuditAction;
  recordType: RecordType;
  recordId: string;
  summary: string;
  changes: FieldChange[];
  source: 'synthetic' | 'simulated-import';
  department?: string;
  notes?: string;
}

export interface AuditDataset {
  datasetName: string;
  synthetic: true;
  periodStart: string;
  periodEnd: string;
  totalEvents: number;
  events: AuditEvent[];
}

export type WorkspaceView = 'overview' | 'audit-trail' | 'starred' | 'users';

export type SidebarSection = WorkspaceView | 'import' | 'export';

export interface SyntheticUserProfile {
  name: string;
  initials: string;
  role: string;
  department: string;
  focusArea: string;
  synthetic: true;
}

export interface UserDirectorySummary {
  user: string;
  initials: string;
  role: string;
  department: string;
  focusArea: string;
  count: number;
  percentage: number;
  actionCounts: Record<AuditAction, number>;
  latestTimestamp: string | null;
  isSyntheticProfile: boolean;
}

export interface ActiveFilterChip {
  key: string;
  label: string;
  value: string;
  clearPatch: Partial<FilterState>;
}

export interface DailyActivityPoint {
  dateKey: string;
  shortLabel: string;
  label: string;
  totalCount: number;
  filteredCount: number;
  isToday: boolean;
}

export interface ActionDistributionItem {
  action: AuditAction;
  count: number;
  percentage: number;
}

export interface UserActivityItem {
  user: string;
  count: number;
  percentage: number;
}

export interface RecordTypeDistributionItem {
  recordType: RecordType;
  count: number;
  percentage: number;
}

export interface ChronologicalInsight {
  latestEvent: AuditEvent | null;
  peakDayLabel: string | null;
  peakDayCount: number;
  averagePerDay: number;
  approvals: number;
  updates: number;
  rejections: number;
}

export interface DateGroup {
  dateKey: string;
  label: string;
  count: number;
  events: AuditEvent[];
}

export interface FilterState {
  search: string;
  user: string;
  action: AuditAction | '';
  recordType: RecordType | '';
  dateFrom: string;
  dateTo: string;
  starredOnly: boolean;
}

export type ImportOutcomeStatus =
  | 'imported'
  | 'duplicate'
  | 'conflict'
  | 'invalid';

export interface ImportRowResult {
  rowNumber: number;
  id: string;
  status: ImportOutcomeStatus;
  reason: string;
  event?: AuditEvent;
}

export interface ImportSummary {
  totalRows: number;
  imported: number;
  skipped: number;
  duplicate: number;
  conflict: number;
  invalid: number;
  rows: ImportRowResult[];
}

export type ImportFileFormat = 'csv' | 'json';

export interface ImportPreviewResult {
  ok: boolean;
  fileError: string | null;
  format: ImportFileFormat;
  summary: ImportSummary | null;
  detectedHeaders: string[];
}

export type ExportFormat = 'csv' | 'json';

export type ExportScope = 'filtered' | 'selected';

export type ExportFieldKey =
  | 'id'
  | 'timestamp'
  | 'user'
  | 'action'
  | 'recordType'
  | 'recordId'
  | 'summary'
  | 'changedFields'
  | 'department'
  | 'source'
  | 'notes';

export interface ExportFieldOption {
  key: ExportFieldKey;
  label: string;
  defaultSelected: boolean;
}

export interface VersionedJsonExport {
  schemaVersion: '1.0';
  exportFormat: 'finance-ops-audit-trail-json';
  exportedAt: string;
  synthetic: true;
  recordCount: number;
  previewShowing?: number;
  fields: ExportFieldKey[];
  records: Array<Partial<Record<ExportFieldKey, string>>>;
}
