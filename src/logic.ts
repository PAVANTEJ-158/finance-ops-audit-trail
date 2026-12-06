import type {
  ActionDistributionItem,
  ActiveFilterChip,
  AuditAction,
  AuditDataset,
  AuditEvent,
  ChronologicalInsight,
  DailyActivityPoint,
  DateGroup,
  ExportFieldKey,
  ExportFieldOption,
  ExportFormat,
  ExportScope,
  FieldChange,
  FilterState,
  ImportFileFormat,
  ImportPreviewResult,
  ImportRowResult,
  ImportSummary,
  RecordType,
  RecordTypeDistributionItem,
  SyntheticUserProfile,
  UserActivityItem,
  UserDirectorySummary,
  VersionedJsonExport,
} from './types';

export const DATASET_PERIOD = {
  start: '2026-12-01',
  end: '2026-12-07',
  label: '1–7 Dec 2026',
} as const;

export const RECORD_TYPES: readonly RecordType[] = [
  'Invoice',
  'Payment',
  'Expense',
  'Account',
  'Transaction',
  'Vendor',
  'Purchase Order',
];

export const RECORD_TYPE_DESCRIPTIONS: Record<RecordType, string> = {
  Invoice: 'Supplier bills, due dates, and payment terms',
  Payment: 'Outgoing disbursements, rails, and releases',
  Expense: 'Employee spend claims and receipt checks',
  Account: 'Ledger accounts and reconciliation status',
  Transaction: 'Posted journal batches and match status',
  Vendor: 'Supplier onboarding, risk, and tax forms',
  'Purchase Order': 'Approved spend commitments and deliveries',
};

/**
 * Fictional demonstration identities representing finance operations roles.
 * Synthetic demo personas only — not real people.
 */
export const SYNTHETIC_USER_DIRECTORY: readonly SyntheticUserProfile[] = [
  {
    name: 'Maya Patel',
    initials: 'MP',
    role: 'AP Lead',
    department: 'Accounts Payable',
    focusArea: 'Invoice approvals, due dates, and vendor bills',
    synthetic: true,
  },
  {
    name: 'Daniel Brooks',
    initials: 'DB',
    role: 'Treasury Manager',
    department: 'Treasury',
    focusArea: 'Payment batch releases and clearing accounts',
    synthetic: true,
  },
  {
    name: 'Clara Lindholm',
    initials: 'CL',
    role: 'Financial Controller',
    department: 'Financial Control',
    focusArea: 'Policy sign-off, rejections, and close controls',
    synthetic: true,
  },
  {
    name: 'Kenji Sato',
    initials: 'KS',
    role: 'Procurement Specialist',
    department: 'Procurement',
    focusArea: 'Purchase order terms and supplier commitments',
    synthetic: true,
  },
  {
    name: 'Amara Okafor',
    initials: 'AO',
    role: 'Senior Accountant',
    department: 'General Ledger',
    focusArea: 'Transaction matching and ledger reconciliation',
    synthetic: true,
  },
  {
    name: 'Lucas Ferreira',
    initials: 'LF',
    role: 'AP Analyst',
    department: 'Accounts Payable',
    focusArea: 'Expense review and invoice coding updates',
    synthetic: true,
  },
  {
    name: 'Hannah Gallagher',
    initials: 'HG',
    role: 'Compliance Auditor',
    department: 'Internal Audit',
    focusArea: 'Exceptions, archival reviews, and payment audits',
    synthetic: true,
  },
  {
    name: 'Tariq Al-Mansoor',
    initials: 'TA',
    role: 'Treasury Analyst',
    department: 'Treasury',
    focusArea: 'Rail configuration and bank transaction setup',
    synthetic: true,
  },
  {
    name: 'Nadia Novak',
    initials: 'NN',
    role: 'Vendor Operations',
    department: 'Procurement',
    focusArea: 'Supplier onboarding, tax forms, and vendor lifecycle',
    synthetic: true,
  },
];

const SYNTHETIC_PROFILE_MAP = new Map<string, SyntheticUserProfile>(
  SYNTHETIC_USER_DIRECTORY.map((profile) => [profile.name, profile]),
);

/**
 * Derive consistent 1-2 character initials for avatars (supports multi-word names and imported "User A").
 */
export function getUserInitials(user: string): string {
  const parts = user.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 2 && parts[0].toLowerCase() === 'user' && parts[1].length === 1) {
    return parts[1].toUpperCase();
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Resolve role/department metadata for a synthetic actor or fall back cleanly for imported names.
 */
export function getUserProfile(
  name: string,
  fallbackDepartment?: string,
): {
  name: string;
  initials: string;
  role: string;
  department: string;
  focusArea: string;
  isSyntheticProfile: boolean;
} {
  const profile = SYNTHETIC_PROFILE_MAP.get(name);
  if (profile) {
    return {
      name: profile.name,
      initials: profile.initials,
      role: profile.role,
      department: profile.department,
      focusArea: profile.focusArea,
      isSyntheticProfile: true,
    };
  }
  return {
    name,
    initials: getUserInitials(name),
    role: 'Imported Actor',
    department: fallbackDepartment?.trim() || 'Imported Records',
    focusArea: 'Imported session audit events',
    isSyntheticProfile: false,
  };
}

export const AUDIT_ACTIONS: readonly AuditAction[] = [
  'Created',
  'Updated',
  'Approved',
  'Rejected',
  'Deleted',
];

export const RECORD_TYPE_SET: ReadonlySet<string> = new Set(RECORD_TYPES);
export const AUDIT_ACTION_SET: ReadonlySet<string> = new Set(AUDIT_ACTIONS);

/**
 * Parse RFC 4180 CSV text into rows of string cells.
 * Handles UTF-8 BOM, quoted fields, escaped double quotes (""), CRLF/LF newlines,
 * empty input, and rejects malformed quoted fields.
 */
export function parseCsvText(text: string): string[][] {
  const input = text.startsWith('\uFEFF') ? text.slice(1) : text;
  if (input.length === 0) {
    return [];
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  let atFieldStart = true;
  let justClosedQuote = false;
  let rowNumber = 1;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
          justClosedQuote = true;
        }
      } else {
        if (ch === '\n') {
          rowNumber++;
        }
        cell += ch;
      }
      continue;
    }

    if (justClosedQuote) {
      if (ch === ',') {
        row.push(cell);
        cell = '';
        atFieldStart = true;
        justClosedQuote = false;
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && input[i + 1] === '\n') {
          i++;
        }
        row.push(cell);
        if (row.some((value) => value.length > 0)) {
          rows.push(row);
        }
        row = [];
        cell = '';
        atFieldStart = true;
        justClosedQuote = false;
        rowNumber++;
      } else {
        throw new Error(`Malformed CSV: unexpected character after closing quote at row ${rowNumber}`);
      }
      continue;
    }

    if (ch === '"') {
      if (!atFieldStart) {
        throw new Error(`Malformed CSV: unexpected quote in unquoted field at row ${rowNumber}`);
      }
      inQuotes = true;
      atFieldStart = false;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
      atFieldStart = true;
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && input[i + 1] === '\n') {
        i++;
      }
      row.push(cell);
      if (row.some((value) => value.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = '';
      atFieldStart = true;
      rowNumber++;
    } else {
      cell += ch;
      atFieldStart = false;
    }
  }

  if (inQuotes) {
    throw new Error(`Malformed CSV: unclosed quoted field at row ${rowNumber}`);
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((value) => value.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

/**
 * Convert a Date instance to a YYYY-MM-DD key in the user's local calendar.
 */
export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Return "Today", "Yesterday", or a readable calendar date relative to `now`
 * (defaults to the actual system clock via `new Date()`).
 */
export function getDynamicDateLabel(timestamp: string, now: Date = new Date()): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) {
    return 'Invalid Date';
  }

  const todayKey = toLocalDateKey(now);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = toLocalDateKey(yesterday);
  const eventKey = toLocalDateKey(parsed);

  if (eventKey === todayKey) {
    return 'Today';
  }
  if (eventKey === yesterdayKey) {
    return 'Yesterday';
  }

  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Aggregate event counts using a JavaScript Map hash table.
 */
export function countByField(
  events: readonly AuditEvent[],
  selector: (event: AuditEvent) => string,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const event of events) {
    const key = selector(event);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Validate the runtime structure of the loaded audit dataset JSON so malformed
 * data produces clear, actionable error messages.
 */
export function validateDatasetPayload(raw: unknown): AuditDataset {
  if (!isPlainObject(raw)) {
    throw new Error('Invalid dataset format: expected a JSON object.');
  }
  if (!isNonEmptyString(raw.datasetName)) {
    throw new Error('Invalid dataset format: missing datasetName.');
  }
  if (raw.synthetic !== true) {
    throw new Error('Invalid dataset format: dataset must be marked synthetic: true.');
  }
  if (!isNonEmptyString(raw.periodStart) || !isNonEmptyString(raw.periodEnd)) {
    throw new Error('Invalid dataset format: missing periodStart or periodEnd.');
  }
  if (!Array.isArray(raw.events)) {
    throw new Error('Invalid dataset format: missing events array.');
  }

  for (let i = 0; i < raw.events.length; i++) {
    const item = raw.events[i];
    if (!isPlainObject(item)) {
      throw new Error(`Invalid dataset event at index ${i}: expected an object.`);
    }
    if (
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.user) ||
      !isNonEmptyString(item.recordId) ||
      !isNonEmptyString(item.summary)
    ) {
      throw new Error(`Invalid dataset event at index ${i}: missing required text fields.`);
    }
    if (!isNonEmptyString(item.timestamp) || !isValidIsoTimestamp(item.timestamp)) {
      throw new Error(`Invalid dataset event at index ${i}: invalid timestamp.`);
    }
    if (!isNonEmptyString(item.action) || !AUDIT_ACTION_SET.has(item.action)) {
      throw new Error(`Invalid dataset event at index ${i}: unsupported action "${String(item.action)}".`);
    }
    if (!isNonEmptyString(item.recordType) || !RECORD_TYPE_SET.has(item.recordType)) {
      throw new Error(`Invalid dataset event at index ${i}: unsupported recordType "${String(item.recordType)}".`);
    }
    if (!Array.isArray(item.changes)) {
      throw new Error(`Invalid dataset event at index ${i}: changes must be an array.`);
    }
    for (const change of item.changes) {
      if (!isPlainObject(change) || !isNonEmptyString(change.field)) {
        throw new Error(`Invalid dataset event at index ${i}: each change entry must include a field name.`);
      }
    }
  }

  return raw as unknown as AuditDataset;
}

/**
 * Load the primary synthetic audit dataset from public/data/audit-events.json.
 */
export async function loadAuditDataset(
  url = '/data/audit-events.json',
): Promise<AuditDataset> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load audit dataset (${response.status} ${response.statusText})`);
  }
  const data: unknown = await response.json();
  return validateDatasetPayload(data);
}

export const STARRED_STORAGE_KEY = 'finance-ops-starred-events';

export const DEFAULT_FILTERS: FilterState = {
  search: '',
  user: '',
  action: '',
  recordType: '',
  dateFrom: '',
  dateTo: '',
  starredOnly: false,
};

/**
 * Load starred event IDs from browser localStorage into a Set for O(1) lookup.
 */
export function loadStarredIds(
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined' ? window.localStorage : undefined,
): Set<string> {
  if (!storage) {
    return new Set();
  }
  try {
    const raw = storage.getItem(STARRED_STORAGE_KEY);
    if (!raw) {
      return new Set();
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return new Set();
    }
    return new Set(parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0));
  } catch {
    return new Set();
  }
}

/**
 * Persist starred event IDs to browser localStorage.
 */
export function saveStarredIds(
  ids: ReadonlySet<string>,
  storage: Pick<Storage, 'setItem'> | undefined = typeof window !== 'undefined' ? window.localStorage : undefined,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(STARRED_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage quota or private-browsing errors cleanly
  }
}

/**
 * Return a new Set with `eventId` added if absent, or removed if present.
 */
export function toggleStarredId(current: ReadonlySet<string>, eventId: string): Set<string> {
  const next = new Set(current);
  if (next.has(eventId)) {
    next.delete(eventId);
  } else {
    next.add(eventId);
  }
  return next;
}

/**
 * Sort events newest-first using parsed UTC epoch milliseconds (tie-break by ID descending).
 */
export function sortEventsNewestFirst(events: readonly AuditEvent[]): AuditEvent[] {
  return [...events].sort((a, b) => {
    const timeA = Date.parse(a.timestamp);
    const timeB = Date.parse(b.timestamp);
    const validA = Number.isNaN(timeA) ? -Infinity : timeA;
    const validB = Number.isNaN(timeB) ? -Infinity : timeB;
    if (validB !== validA) {
      return validB - validA;
    }
    return b.id.localeCompare(a.id);
  });
}

/**
 * Format an event's timestamp into local HH:MM with timezone abbreviation.
 */
export function formatEventTime(timestamp: string): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) {
    return 'Invalid Time';
  }
  return parsed.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

/**
 * Format an event's timestamp into local HH:MM without repeating the timezone suffix.
 */
export function formatEventClock(timestamp: string): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) {
    return 'Invalid Time';
  }
  return parsed.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Extract the local short timezone label (e.g., GMT+5:30 or UTC) once per date group.
 */
export function getLocalTimezoneLabel(timestamp: string): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZoneName: 'short',
  }).formatToParts(parsed);
  return parts.find((part) => part.type === 'timeZoneName')?.value ?? '';
}

/**
 * Render display summaries with a typographic arrow without mutating stored or exported data.
 */
export function formatSummaryArrow(summary: string): string {
  return summary.replace(/ -> /g, ' \u2192 ');
}

/**
 * Return sorted unique user names from the event list using a Set.
 */
export function getUniqueUsers(events: readonly AuditEvent[]): string[] {
  const users = new Set<string>();
  for (const event of events) {
    users.add(event.user);
  }
  return Array.from(users).sort((a, b) => a.localeCompare(b));
}

/**
 * Filter events by starred flag, user, action, record type, date range, and search keywords.
 */
export function filterEvents(
  events: readonly AuditEvent[],
  filters: FilterState,
  starredIds: ReadonlySet<string>,
): AuditEvent[] {
  const query = filters.search.trim().toLowerCase();

  return events.filter((event) => {
    if (filters.starredOnly && !starredIds.has(event.id)) {
      return false;
    }
    if (filters.user && event.user !== filters.user) {
      return false;
    }
    if (filters.action && event.action !== filters.action) {
      return false;
    }
    if (filters.recordType && event.recordType !== filters.recordType) {
      return false;
    }

    if (filters.dateFrom || filters.dateTo) {
      const parsed = new Date(event.timestamp);
      if (Number.isNaN(parsed.getTime())) {
        return false;
      }
      const eventKey = toLocalDateKey(parsed);
      if (filters.dateFrom && eventKey < filters.dateFrom) {
        return false;
      }
      if (filters.dateTo && eventKey > filters.dateTo) {
        return false;
      }
    }

    if (query.length > 0) {
      const changeText = event.changes
        .map((change) => `${change.field} ${change.before ?? ''} ${change.after ?? ''}`)
        .join(' ');
      const searchable = [
        event.id,
        event.user,
        event.recordId,
        event.recordType,
        event.action,
        event.summary,
        event.department ?? '',
        event.notes ?? '',
        changeText,
      ]
        .join(' ')
        .toLowerCase();

      if (!searchable.includes(query)) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Sort events newest-first and group them by local calendar date using a Map.
 */
export function groupEventsByDate(
  events: readonly AuditEvent[],
  now: Date = new Date(),
): DateGroup[] {
  const sorted = sortEventsNewestFirst(events);
  const groups = new Map<string, DateGroup>();

  for (const event of sorted) {
    const parsed = new Date(event.timestamp);
    const dateKey = Number.isNaN(parsed.getTime()) ? 'invalid' : toLocalDateKey(parsed);
    const existing = groups.get(dateKey);

    if (existing) {
      existing.events.push(event);
      existing.count++;
    } else {
      groups.set(dateKey, {
        dateKey,
        label: getDynamicDateLabel(event.timestamp, now),
        count: 1,
        events: [event],
      });
    }
  }

  return Array.from(groups.values());
}

/**
 * Build chronological daily activity points across all loaded events and current filtered events.
 */
export function buildDailyActivitySeries(
  allEvents: readonly AuditEvent[],
  filteredEvents: readonly AuditEvent[],
  now: Date = new Date(),
): DailyActivityPoint[] {
  const byDate = new Map<string, DailyActivityPoint>();

  for (const event of allEvents) {
    const parsed = new Date(event.timestamp);
    if (Number.isNaN(parsed.getTime())) {
      continue;
    }

    const dateKey = toLocalDateKey(parsed);
    const existing = byDate.get(dateKey);
    if (existing) {
      existing.totalCount++;
    } else {
      const label = getDynamicDateLabel(event.timestamp, now);
      const shortLabel = parsed.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
      });
      byDate.set(dateKey, {
        dateKey,
        shortLabel,
        label,
        totalCount: 1,
        filteredCount: 0,
        isToday: label === 'Today',
      });
    }
  }

  for (const event of filteredEvents) {
    const parsed = new Date(event.timestamp);
    if (Number.isNaN(parsed.getTime())) {
      continue;
    }

    const point = byDate.get(toLocalDateKey(parsed));
    if (point) {
      point.filteredCount++;
    }
  }

  return Array.from(byDate.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

/**
 * Aggregate event counts and percentages across canonical AuditAction values.
 */
export function buildActionDistribution(
  events: readonly AuditEvent[],
): ActionDistributionItem[] {
  const counts = countByField(events, (event) => event.action);
  const total = events.length;

  return AUDIT_ACTIONS.map((action) => {
    const count = counts.get(action) ?? 0;
    const percentage = total === 0 ? 0 : Math.round((count / total) * 1000) / 10;
    return { action, count, percentage };
  });
}

/**
 * Aggregate event counts and percentages per user, sorted highest activity first.
 */
export function buildUserActivityDistribution(
  events: readonly AuditEvent[],
): UserActivityItem[] {
  const counts = countByField(events, (event) => event.user);
  const total = events.length;

  return Array.from(counts.entries())
    .map(([user, count]) => ({
      user,
      count,
      percentage: total === 0 ? 0 : Math.round((count / total) * 1000) / 10,
    }))
    .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.user.localeCompare(b.user)));
}

/**
 * Build rich user directory summaries including roles, departments, per-action counts,
 * and latest activity timestamps for every actor present in the dataset.
 */
export function buildUserDirectorySummaries(
  events: readonly AuditEvent[],
): UserDirectorySummary[] {
  const sorted = sortEventsNewestFirst(events);
  const total = events.length;

  const grouped = new Map<
    string,
    {
      count: number;
      department?: string;
      latestTimestamp: string | null;
      actionCounts: Record<AuditAction, number>;
    }
  >();

  for (const event of sorted) {
    let entry = grouped.get(event.user);
    if (!entry) {
      entry = {
        count: 0,
        department: event.department,
        latestTimestamp: event.timestamp,
        actionCounts: {
          Created: 0,
          Updated: 0,
          Approved: 0,
          Rejected: 0,
          Deleted: 0,
        },
      };
      grouped.set(event.user, entry);
    }
    entry.count++;
    entry.actionCounts[event.action]++;
    if (!entry.department && event.department) {
      entry.department = event.department;
    }
  }

  return Array.from(grouped.entries())
    .map(([user, entry]) => {
      const profile = getUserProfile(user, entry.department);
      return {
        user,
        initials: profile.initials,
        role: profile.role,
        department: profile.department,
        focusArea: profile.focusArea,
        count: entry.count,
        percentage: total === 0 ? 0 : Math.round((entry.count / total) * 1000) / 10,
        actionCounts: entry.actionCounts,
        latestTimestamp: entry.latestTimestamp,
        isSyntheticProfile: profile.isSyntheticProfile,
      };
    })
    .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.user.localeCompare(b.user)));
}

/**
 * Aggregate event counts and percentages across canonical RecordType values, sorted highest first.
 */
export function buildRecordTypeDistribution(
  events: readonly AuditEvent[],
): RecordTypeDistributionItem[] {
  const counts = countByField(events, (event) => event.recordType);
  const total = events.length;

  return RECORD_TYPES.map((recordType) => {
    const count = counts.get(recordType) ?? 0;
    const percentage = total === 0 ? 0 : Math.round((count / total) * 1000) / 10;
    return { recordType, count, percentage };
  }).sort((a, b) => {
    if (b.count !== a.count) {
      return b.count - a.count;
    }
    return RECORD_TYPES.indexOf(a.recordType) - RECORD_TYPES.indexOf(b.recordType);
  });
}

/**
 * Derive factual chronological summary metrics strictly from loaded/filtered events.
 */
export function buildChronologicalInsight(
  events: readonly AuditEvent[],
  now: Date = new Date(),
): ChronologicalInsight {
  if (events.length === 0) {
    return {
      latestEvent: null,
      peakDayLabel: null,
      peakDayCount: 0,
      averagePerDay: 0,
      approvals: 0,
      updates: 0,
      rejections: 0,
    };
  }

  const sorted = sortEventsNewestFirst(events);
  const series = buildDailyActivitySeries(events, events, now);
  const actionCounts = countByField(events, (event) => event.action);

  let peakDayLabel: string | null = null;
  let peakDayCount = 0;
  for (const point of series) {
    if (point.totalCount > peakDayCount) {
      peakDayCount = point.totalCount;
      peakDayLabel = point.shortLabel;
    }
  }

  const averagePerDay =
    series.length === 0 ? 0 : Math.round((events.length / series.length) * 10) / 10;

  return {
    latestEvent: sorted[0] ?? null,
    peakDayLabel,
    peakDayCount,
    averagePerDay,
    approvals: actionCounts.get('Approved') ?? 0,
    updates: actionCounts.get('Updated') ?? 0,
    rejections: actionCounts.get('Rejected') ?? 0,
  };
}

/**
 * Toggle a single record ID inside an immutable selection Set.
 */
export function toggleSelectedId(
  current: ReadonlySet<string>,
  eventId: string,
): Set<string> {
  const next = new Set(current);
  if (next.has(eventId)) {
    next.delete(eventId);
  } else {
    next.add(eventId);
  }
  return next;
}

/**
 * Select or deselect all currently visible events while preserving any out-of-filter selections.
 */
export function toggleSelectAllVisible(
  current: ReadonlySet<string>,
  visibleEvents: readonly AuditEvent[],
): Set<string> {
  if (visibleEvents.length === 0) {
    return new Set(current);
  }

  const allVisibleSelected = visibleEvents.every((event) => current.has(event.id));
  const next = new Set(current);

  if (allVisibleSelected) {
    for (const event of visibleEvents) {
      next.delete(event.id);
    }
  } else {
    for (const event of visibleEvents) {
      next.add(event.id);
    }
  }

  return next;
}

/**
 * Keep only selected IDs that still exist in the current dataset.
 */
export function pruneSelectedIds(
  selectedIds: ReadonlySet<string>,
  validIds: ReadonlySet<string>,
): Set<string> {
  const next = new Set<string>();
  for (const id of selectedIds) {
    if (validIds.has(id)) {
      next.add(id);
    }
  }
  return next;
}

/**
 * Return selected events sorted newest-first, never including unselected records.
 */
export function getSelectedEvents(
  events: readonly AuditEvent[],
  selectedIds: ReadonlySet<string>,
): AuditEvent[] {
  if (selectedIds.size === 0) {
    return [];
  }
  return sortEventsNewestFirst(events.filter((event) => selectedIds.has(event.id)));
}

/**
 * Partition events by removing selected IDs from the working dataset while returning
 * the removed records for session-level undo.
 */
export function removeEventsByIds(
  currentEvents: readonly AuditEvent[],
  idsToRemove: ReadonlySet<string>,
): { nextEvents: AuditEvent[]; removedEvents: AuditEvent[] } {
  if (idsToRemove.size === 0) {
    return { nextEvents: [...currentEvents], removedEvents: [] };
  }

  const nextEvents: AuditEvent[] = [];
  const removedEvents: AuditEvent[] = [];

  for (const event of currentEvents) {
    if (idsToRemove.has(event.id)) {
      removedEvents.push(event);
    } else {
      nextEvents.push(event);
    }
  }

  return { nextEvents, removedEvents };
}

/**
 * Restore previously removed events into the working dataset without introducing duplicate IDs.
 */
export function restoreRemovedEvents(
  currentEvents: readonly AuditEvent[],
  removedEvents: readonly AuditEvent[],
): AuditEvent[] {
  if (removedEvents.length === 0) {
    return [...currentEvents];
  }

  const existingIds = new Set(currentEvents.map((event) => event.id));
  const uniqueRestored = removedEvents.filter((event) => !existingIds.has(event.id));
  return sortEventsNewestFirst([...uniqueRestored, ...currentEvents]);
}

/**
 * Count how many filter controls inside the Filters panel are currently active.
 */
export function countAdvancedFilters(filters: FilterState): number {
  let count = 0;
  if (filters.user) count++;
  if (filters.action) count++;
  if (filters.recordType) count++;
  if (filters.dateFrom) count++;
  if (filters.dateTo) count++;
  return count;
}

/**
 * Return true when any search or filter criterion is active.
 */
export function hasActiveFilters(filters: FilterState): boolean {
  return (
    filters.search.trim().length > 0 ||
    filters.starredOnly ||
    countAdvancedFilters(filters) > 0
  );
}

/**
 * Count total non-search filter selections active inside the filter panel/chips.
 */
export function countPanelFilters(
  filters: FilterState,
  includeStarred = true,
): number {
  let count = countAdvancedFilters(filters);
  if (includeStarred && filters.starredOnly) {
    count++;
  }
  return count;
}

/**
 * Build removable chip descriptors for currently active filter fields.
 */
export function getActiveFilterChips(
  filters: FilterState,
  options: { includeStarred?: boolean } = {},
): ActiveFilterChip[] {
  const includeStarred = options.includeStarred ?? true;
  const chips: ActiveFilterChip[] = [];
  const trimmedSearch = filters.search.trim();

  if (trimmedSearch.length > 0) {
    chips.push({
      key: 'search',
      label: 'Search',
      value: trimmedSearch,
      clearPatch: { search: '' },
    });
  }
  if (filters.user) {
    chips.push({
      key: 'user',
      label: 'User',
      value: filters.user,
      clearPatch: { user: '' },
    });
  }
  if (filters.action) {
    chips.push({
      key: 'action',
      label: 'Action',
      value: filters.action,
      clearPatch: { action: '' },
    });
  }
  if (filters.recordType) {
    chips.push({
      key: 'recordType',
      label: 'Record Type',
      value: filters.recordType,
      clearPatch: { recordType: '' },
    });
  }
  if (filters.dateFrom && filters.dateFrom === filters.dateTo) {
    chips.push({
      key: 'date',
      label: 'Date',
      value: filters.dateFrom,
      clearPatch: { dateFrom: '', dateTo: '' },
    });
  } else {
    if (filters.dateFrom) {
      chips.push({
        key: 'dateFrom',
        label: 'From',
        value: filters.dateFrom,
        clearPatch: { dateFrom: '' },
      });
    }
    if (filters.dateTo) {
      chips.push({
        key: 'dateTo',
        label: 'To',
        value: filters.dateTo,
        clearPatch: { dateTo: '' },
      });
    }
  }
  if (includeStarred && filters.starredOnly) {
    chips.push({
      key: 'starredOnly',
      label: 'Scope',
      value: 'Starred only',
      clearPatch: { starredOnly: false },
    });
  }

  return chips;
}

/* -------------------------------------------------------------------------- */
/* Stage 4: Import Pipeline (File Validation, Normalization, Preview, Apply)  */
/* -------------------------------------------------------------------------- */

export const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

const SENSITIVE_FIELD_PATTERN =
  /(password|passcode|secret|token|apikey|cardnumber|accountnumber|cvv|ssn|iban|routingnumber)/i;

/**
 * Detect sensitive field names even when separated by underscores, hyphens, or spaces
 * (for example: account_number, card_number, api_key, user_password, auth_token).
 */
export function isSensitiveFieldName(fieldName: string): boolean {
  const compact = fieldName.replace(/[\s_-]+/g, '');
  return SENSITIVE_FIELD_PATTERN.test(compact);
}

const ISO_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

/**
 * Validate uploaded filename extension and size before reading contents.
 */
export function validateImportFile(
  fileName: string,
  fileSizeBytes: number,
): { ok: true; format: ImportFileFormat } | { ok: false; error: string } {
  const lower = fileName.trim().toLowerCase();
  let format: ImportFileFormat | null = null;
  if (lower.endsWith('.csv')) {
    format = 'csv';
  } else if (lower.endsWith('.json')) {
    format = 'json';
  }

  if (!format) {
    return {
      ok: false,
      error: 'Unsupported file type. Please choose a .csv or .json template file.',
    };
  }
  if (fileSizeBytes <= 0) {
    return {
      ok: false,
      error: 'The selected file is empty (0 bytes).',
    };
  }
  if (fileSizeBytes > MAX_IMPORT_FILE_BYTES) {
    return {
      ok: false,
      error: 'File exceeds the 2 MB prototype upload limit.',
    };
  }
  return { ok: true, format };
}

/**
 * Validate ISO-style calendar date/timestamp strings and reject calendar rollovers
 * (such as 2026-02-31 or 2026-13-45).
 */
export function isValidIsoTimestamp(value: string): boolean {
  const trimmed = value.trim();
  const match = ISO_TIMESTAMP_PATTERN.exec(trimmed);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() + 1 !== month ||
    calendarCheck.getUTCDate() !== day
  ) {
    return false;
  }

  return !Number.isNaN(Date.parse(trimmed));
}

interface ParsedSourceRow {
  rowNumber: number;
  raw: Record<string, unknown> | null;
  parseError: string | null;
}

function parseImportSource(
  text: string,
  format: ImportFileFormat,
): { ok: true; rows: ParsedSourceRow[]; headers: string[] } | { ok: false; error: string } {
  if (text.trim().length === 0) {
    return { ok: false, error: 'The uploaded file contains no readable data.' };
  }

  if (format === 'csv') {
    let table: string[][];
    try {
      table = parseCsvText(text);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to parse CSV file.';
      return { ok: false, error: msg };
    }

    if (table.length === 0) {
      return { ok: false, error: 'CSV file contains no rows.' };
    }

    const headers = table[0].map((header) => header.trim());
    if (headers.every((header) => header.length === 0)) {
      return { ok: false, error: 'CSV header row is empty.' };
    }
    if (table.length === 1) {
      return { ok: false, error: 'CSV file contains headers but no data rows.' };
    }

    const rows: ParsedSourceRow[] = [];
    for (let i = 1; i < table.length; i++) {
      const cells = table[i];
      const rowNumber = i + 1;
      if (cells.length !== headers.length) {
        rows.push({
          rowNumber,
          raw: { id: cells[0] ?? '' },
          parseError: `Expected ${headers.length} columns but found ${cells.length}.`,
        });
        continue;
      }

      const raw: Record<string, unknown> = Object.create(null);
      for (let col = 0; col < headers.length; col++) {
        const key = headers[col];
        if (key.length > 0 && !FORBIDDEN_RAW_KEYS.has(key)) {
          raw[key] = cells[col];
        }
      }
      rows.push({ rowNumber, raw, parseError: null });
    }

    return { ok: true, rows, headers };
  }

  // JSON format
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Malformed JSON file: unable to parse JSON syntax.' };
  }

  let list: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (isPlainObject(parsed) && Array.isArray(parsed.events)) {
    list = parsed.events;
  } else if (isPlainObject(parsed) && Array.isArray(parsed.records)) {
    list = parsed.records;
  }

  if (!list) {
    return {
      ok: false,
      error: 'JSON import must be an array of audit records (or an object with an events/records array).',
    };
  }
  if (list.length === 0) {
    return { ok: false, error: 'JSON import contains zero records.' };
  }

  const headerSet = new Set<string>();
  const rows: ParsedSourceRow[] = list.map((entry, index) => {
    const rowNumber = index + 1;
    if (!isPlainObject(entry)) {
      return {
        rowNumber,
        raw: null,
        parseError: 'Record must be a JSON object.',
      };
    }
    for (const key of Object.keys(entry)) {
      headerSet.add(key);
    }
    return { rowNumber, raw: entry, parseError: null };
  });

  return { ok: true, rows, headers: Array.from(headerSet) };
}

const FORBIDDEN_RAW_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasOwn(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function readStringAlias(raw: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    if (!hasOwn(raw, key)) continue;
    const value = raw[key];
    if (typeof value === 'string') {
      return value.trim();
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value).trim();
    }
  }
  return '';
}

function readOptionalStringAlias(raw: Record<string, unknown>, keys: readonly string[]): string | undefined {
  const val = readStringAlias(raw, keys);
  return val.length > 0 ? val : undefined;
}

function isPrimitiveChangeValue(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

function findRawAliasValue(
  raw: Record<string, unknown>,
  keys: readonly string[],
): { found: boolean; value: unknown } {
  for (const key of keys) {
    if (hasOwn(raw, key) && raw[key] !== undefined) {
      return { found: true, value: raw[key] };
    }
  }
  return { found: false, value: undefined };
}

function normalizeChanges(raw: Record<string, unknown>): {
  changes: FieldChange[];
  error: string | null;
} {
  if (hasOwn(raw, 'changes') && raw.changes !== undefined && raw.changes !== null) {
    if (!Array.isArray(raw.changes)) {
      return { changes: [], error: 'changes must be an array when provided.' };
    }
    const changes: FieldChange[] = [];
    for (const entry of raw.changes) {
      if (!isPlainObject(entry) || !isNonEmptyString(entry.field)) {
        return { changes: [], error: 'each change item must include a non-empty field name.' };
      }
      if (!isPrimitiveChangeValue(entry.before) || !isPrimitiveChangeValue(entry.after)) {
        return {
          changes: [],
          error: 'change before/after values must be primitive text, number, boolean, or null.',
        };
      }
      const field = entry.field.trim();
      const before =
        entry.before === null || entry.before === undefined ? null : String(entry.before).trim();
      const after =
        entry.after === null || entry.after === undefined ? null : String(entry.after).trim();
      changes.push({ field, before, after });
    }
    return { changes, error: null };
  }

  const beforeRaw = findRawAliasValue(raw, ['beforeValue', 'before_value', 'before']);
  const afterRaw = findRawAliasValue(raw, ['afterValue', 'after_value', 'after']);
  if (
    (beforeRaw.found && !isPrimitiveChangeValue(beforeRaw.value)) ||
    (afterRaw.found && !isPrimitiveChangeValue(afterRaw.value))
  ) {
    return {
      changes: [],
      error: 'change before/after values must be primitive text, number, boolean, or null.',
    };
  }

  const changedField = readStringAlias(raw, ['changedField', 'changed_field', 'field']);
  const beforeValue = readOptionalStringAlias(raw, ['beforeValue', 'before_value', 'before']) ?? null;
  const afterValue = readOptionalStringAlias(raw, ['afterValue', 'after_value', 'after']) ?? null;

  if (changedField.length > 0) {
    return {
      changes: [{ field: changedField, before: beforeValue, after: afterValue }],
      error: null,
    };
  }

  return { changes: [], error: null };
}

interface NormalizedCandidate {
  id: string;
  timestamp: string;
  user: string;
  action: string;
  recordType: string;
  recordId: string;
  summary: string;
  changes: FieldChange[];
  changesError: string | null;
  department?: string;
  notes?: string;
}

/**
 * Normalize camelCase and snake_case incoming fields into a consistent shape
 * while preserving the original timestamp string.
 */
export function normalizeImportRecord(raw: Record<string, unknown>): NormalizedCandidate {
  const { changes, error: changesError } = normalizeChanges(raw);

  return {
    id: readStringAlias(raw, ['id', 'eventId', 'event_id']),
    timestamp: readStringAlias(raw, ['timestamp', 'created_at', 'event_time', 'eventTime']),
    user: readStringAlias(raw, ['user', 'userName', 'user_name']),
    action: readStringAlias(raw, ['action', 'event_action', 'eventAction']),
    recordType: readStringAlias(raw, ['recordType', 'record_type']),
    recordId: readStringAlias(raw, ['recordId', 'record_id']),
    summary: readStringAlias(raw, ['summary', 'change_summary', 'description']),
    changes,
    changesError,
    department: readOptionalStringAlias(raw, ['department', 'dept']),
    notes: readOptionalStringAlias(raw, ['notes', 'note']),
  };
}

function validateImportCandidate(candidate: NormalizedCandidate): {
  event: AuditEvent | null;
  errors: string[];
} {
  const errors: string[] = [];

  if (!candidate.id) {
    errors.push('missing required id');
  }
  if (!candidate.timestamp) {
    errors.push('missing required timestamp');
  } else if (!isValidIsoTimestamp(candidate.timestamp)) {
    errors.push(`invalid timestamp "${candidate.timestamp}"`);
  }
  if (!candidate.user) {
    errors.push('missing required user');
  }
  if (!candidate.action) {
    errors.push('missing required action');
  } else if (!AUDIT_ACTION_SET.has(candidate.action)) {
    errors.push(`unsupported action "${candidate.action}"`);
  }
  if (!candidate.recordType) {
    errors.push('missing required recordType');
  } else if (!RECORD_TYPE_SET.has(candidate.recordType)) {
    errors.push(`unsupported recordType "${candidate.recordType}"`);
  }
  if (!candidate.recordId) {
    errors.push('missing required recordId');
  }
  if (!candidate.summary) {
    errors.push('missing required summary');
  }
  if (candidate.changesError) {
    errors.push(candidate.changesError);
  }
  for (const change of candidate.changes) {
    if (isSensitiveFieldName(change.field)) {
      errors.push(`sensitive change field "${change.field}" is not permitted`);
    }
  }

  if (errors.length > 0) {
    return { event: null, errors };
  }

  return {
    event: {
      id: candidate.id,
      timestamp: candidate.timestamp,
      user: candidate.user,
      action: candidate.action as AuditAction,
      recordType: candidate.recordType as RecordType,
      recordId: candidate.recordId,
      summary: candidate.summary,
      changes: candidate.changes,
      source: 'simulated-import',
      department: candidate.department,
      notes: candidate.notes,
    },
    errors: [],
  };
}

/**
 * Build a read-only import preview without mutating application state.
 * Mutually exclusive outcome priority per row:
 *   invalid -> conflict (existing dataset ID) -> duplicate (seen earlier in upload) -> imported (eligible)
 */
export function previewImportData(
  text: string,
  format: ImportFileFormat,
  existingIds: ReadonlySet<string>,
): ImportPreviewResult {
  const parsed = parseImportSource(text, format);
  if (!parsed.ok) {
    return {
      ok: false,
      fileError: parsed.error,
      format,
      summary: null,
      detectedHeaders: [],
    };
  }

  const seenInFile = new Set<string>();
  const rows: ImportRowResult[] = [];
  let imported = 0;
  let duplicate = 0;
  let conflict = 0;
  let invalid = 0;

  for (const entry of parsed.rows) {
    if (entry.parseError || !entry.raw) {
      const rawId = entry.raw ? readStringAlias(entry.raw, ['id', 'eventId', 'event_id']) : '';
      invalid++;
      rows.push({
        rowNumber: entry.rowNumber,
        id: rawId || `(row ${entry.rowNumber})`,
        status: 'invalid',
        reason: entry.parseError ?? 'Malformed record.',
      });
      continue;
    }

    const candidate = normalizeImportRecord(entry.raw);
    const { event, errors } = validateImportCandidate(candidate);
    const displayId = candidate.id || `(row ${entry.rowNumber})`;

    if (!event) {
      invalid++;
      rows.push({
        rowNumber: entry.rowNumber,
        id: displayId,
        status: 'invalid',
        reason: `Invalid: ${errors.join('; ')}.`,
      });
      continue;
    }

    if (existingIds.has(event.id)) {
      conflict++;
      rows.push({
        rowNumber: entry.rowNumber,
        id: event.id,
        status: 'conflict',
        reason: `Conflict: event ID "${event.id}" already exists in the current dataset (skipped).`,
      });
      continue;
    }

    if (seenInFile.has(event.id)) {
      duplicate++;
      rows.push({
        rowNumber: entry.rowNumber,
        id: event.id,
        status: 'duplicate',
        reason: `Duplicate: event ID "${event.id}" appeared earlier in this uploaded file (skipped).`,
      });
      continue;
    }

    seenInFile.add(event.id);
    imported++;
    rows.push({
      rowNumber: entry.rowNumber,
      id: event.id,
      status: 'imported',
      reason: `Valid ${event.recordType} (${event.action}) ready for simulated import.`,
      event,
    });
  }

  const skipped = duplicate + conflict + invalid;
  return {
    ok: true,
    fileError: null,
    format,
    detectedHeaders: parsed.headers,
    summary: {
      totalRows: parsed.rows.length,
      imported,
      skipped,
      duplicate,
      conflict,
      invalid,
      rows,
    },
  };
}

/**
 * Apply eligible records from a confirmed ImportSummary into a new events array.
 * Re-checks existing IDs via Set so repeated applies can never introduce duplicate IDs.
 */
export function applyImportSummary(
  currentEvents: readonly AuditEvent[],
  previewSummary: ImportSummary,
): { nextEvents: AuditEvent[]; appliedSummary: ImportSummary } {
  const existingIds = new Set(currentEvents.map((event) => event.id));
  const addedEvents: AuditEvent[] = [];
  const finalRows: ImportRowResult[] = [];

  let imported = 0;
  let duplicate = 0;
  let conflict = 0;
  let invalid = 0;

  for (const row of previewSummary.rows) {
    if (row.status === 'imported' && row.event) {
      if (existingIds.has(row.event.id)) {
        conflict++;
        finalRows.push({
          rowNumber: row.rowNumber,
          id: row.id,
          status: 'conflict',
          reason: `Conflict: event ID "${row.event.id}" already exists in the current dataset (skipped).`,
        });
      } else {
        existingIds.add(row.event.id);
        addedEvents.push(row.event);
        imported++;
        finalRows.push({
          ...row,
          reason: `Imported into in-memory dataset (${row.event.recordType}, ${row.event.action}).`,
        });
      }
      continue;
    }

    if (row.status === 'duplicate') duplicate++;
    else if (row.status === 'conflict') conflict++;
    else invalid++;

    finalRows.push(row);
  }

  const skipped = duplicate + conflict + invalid;
  return {
    nextEvents: [...addedEvents, ...currentEvents],
    appliedSummary: {
      totalRows: previewSummary.totalRows,
      imported,
      skipped,
      duplicate,
      conflict,
      invalid,
      rows: finalRows,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Stage 4: Export Pipeline (Allowlist, Formula Protection, CSV & JSON)       */
/* -------------------------------------------------------------------------- */

export const EXPORT_FIELDS: readonly ExportFieldOption[] = [
  { key: 'id', label: 'Event ID', defaultSelected: true },
  { key: 'timestamp', label: 'Timestamp', defaultSelected: true },
  { key: 'user', label: 'User', defaultSelected: true },
  { key: 'action', label: 'Action', defaultSelected: true },
  { key: 'recordType', label: 'Record Type', defaultSelected: true },
  { key: 'recordId', label: 'Record ID', defaultSelected: true },
  { key: 'summary', label: 'Changes Summary', defaultSelected: true },
  { key: 'changedFields', label: 'Changed Fields (Before/After)', defaultSelected: true },
  { key: 'department', label: 'Department', defaultSelected: false },
  { key: 'source', label: 'Source', defaultSelected: false },
  { key: 'notes', label: 'Notes', defaultSelected: false },
];

export const DEFAULT_EXPORT_FIELDS: readonly ExportFieldKey[] = EXPORT_FIELDS
  .filter((option) => option.defaultSelected)
  .map((option) => option.key);

/**
 * Filter selected fields against the explicit EXPORT_FIELDS allowlist in canonical order.
 */
export function resolveAllowedExportFields(
  selected: readonly ExportFieldKey[],
): ExportFieldKey[] {
  const requested = new Set<string>(selected);
  return EXPORT_FIELDS
    .map((option) => option.key)
    .filter((key) => requested.has(key));
}

export function formatChangesForExport(changes: readonly FieldChange[]): string {
  if (changes.length === 0) {
    return '';
  }
  return changes
    .map((change) => `${change.field}: ${change.before ?? '(none)'} -> ${change.after ?? '(none)'}`)
    .join('; ');
}

function getExportFieldValue(event: AuditEvent, field: ExportFieldKey): string {
  switch (field) {
    case 'id':
      return event.id;
    case 'timestamp':
      return event.timestamp;
    case 'user':
      return event.user;
    case 'action':
      return event.action;
    case 'recordType':
      return event.recordType;
    case 'recordId':
      return event.recordId;
    case 'summary':
      return event.summary;
    case 'changedFields':
      return formatChangesForExport(event.changes);
    case 'department':
      return event.department ?? '';
    case 'source':
      return event.source;
    case 'notes':
      return event.notes ?? '';
  }
}

/**
 * Neutralize spreadsheet formula injection when a cell starts with =, +, -, @,
 * or leading whitespace/newlines/control characters followed by those triggers.
 */
export function neutralizeCsvFormula(value: string): string {
  if (
    /^[\t\r\n ]*[=+\-@]/.test(value) ||
    value.startsWith('\t') ||
    value.startsWith('\r') ||
    value.startsWith('\n')
  ) {
    return `'${value}`;
  }
  return value;
}

/**
 * Escape a single CSV cell according to RFC 4180 after applying formula protection.
 */
export function escapeCsvCell(value: string): string {
  const safe = neutralizeCsvFormula(value);
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Serialize audit events into RFC 4180 CSV using only allowlisted selected fields.
 */
export function buildCsvExport(
  events: readonly AuditEvent[],
  selectedFields: readonly ExportFieldKey[],
): string {
  const allowedFields = resolveAllowedExportFields(selectedFields);
  if (allowedFields.length === 0) {
    return '';
  }

  const lines: string[] = [allowedFields.map(escapeCsvCell).join(',')];
  for (const event of events) {
    const row = allowedFields.map((field) => escapeCsvCell(getExportFieldValue(event, field)));
    lines.push(row.join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

/**
 * Serialize audit events into a versioned, allowlisted JSON export envelope.
 */
export function buildJsonExport(
  events: readonly AuditEvent[],
  selectedFields: readonly ExportFieldKey[],
  now: Date = new Date(),
): string {
  const allowedFields = resolveAllowedExportFields(selectedFields);
  const records = events.map((event) => {
    const record: Partial<Record<ExportFieldKey, string>> = {};
    for (const field of allowedFields) {
      record[field] = getExportFieldValue(event, field);
    }
    return record;
  });

  const payload: VersionedJsonExport = {
    schemaVersion: '1.0',
    exportFormat: 'finance-ops-audit-trail-json',
    exportedAt: now.toISOString(),
    synthetic: true,
    recordCount: records.length,
    fields: allowedFields,
    records,
  };

  return JSON.stringify(payload, null, 2) + '\n';
}

/**
 * Build a truncated JSON preview that preserves the true total export recordCount
 * while indicating how many sample records are displayed.
 */
export function buildJsonExportPreview(
  events: readonly AuditEvent[],
  selectedFields: readonly ExportFieldKey[],
  maxRows = 5,
  now: Date = new Date(),
): string {
  const allowedFields = resolveAllowedExportFields(selectedFields);
  const sampleEvents = events.slice(0, maxRows);
  const records = sampleEvents.map((event) => {
    const record: Partial<Record<ExportFieldKey, string>> = {};
    for (const field of allowedFields) {
      record[field] = getExportFieldValue(event, field);
    }
    return record;
  });

  const payload: VersionedJsonExport = {
    schemaVersion: '1.0',
    exportFormat: 'finance-ops-audit-trail-json',
    exportedAt: now.toISOString(),
    synthetic: true,
    recordCount: events.length,
    ...(events.length > sampleEvents.length ? { previewShowing: sampleEvents.length } : {}),
    fields: allowedFields,
    records,
  };

  return JSON.stringify(payload, null, 2) + '\n';
}

export function buildExportFilename(
  format: ExportFormat,
  now: Date = new Date(),
  scope: ExportScope = 'filtered',
): string {
  const prefix =
    scope === 'selected'
      ? 'finance-ops-audit-trail-selected'
      : 'finance-ops-audit-trail';
  return `${prefix}-${toLocalDateKey(now)}.${format}`;
}

/**
 * Trigger a client-side file download. Defers Blob URL revocation so slower browsers
 * can start the download safely. Returns true only if download initiation succeeds.
 */
export function triggerBrowserDownload(
  content: string,
  filename: string,
  mimeType: string,
): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return false;
  }

  let objectUrl: string | null = null;
  try {
    const blob = new Blob([content], { type: mimeType });
    objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    const urlToRevoke = objectUrl;
    setTimeout(() => {
      URL.revokeObjectURL(urlToRevoke);
    }, 1000);
    return true;
  } catch {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
    return false;
  }
}
