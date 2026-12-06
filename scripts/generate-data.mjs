import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, '..', 'public', 'data');

const RECORD_TYPES = [
  'Invoice',
  'Payment',
  'Expense',
  'Account',
  'Transaction',
  'Vendor',
  'Purchase Order',
];

const ACTIONS = ['Created', 'Updated', 'Approved', 'Rejected', 'Deleted'];

// Fictional synthetic demonstration identities (not real people) with
// realistic roles and varied activity distribution totaling 250 events.
const USERS = [
  {
    name: 'Maya Patel',
    role: 'AP Lead',
    department: 'Accounts Payable',
    targetCount: 42,
    preferredTypes: ['Invoice', 'Expense', 'Vendor'],
    preferredActions: ['Approved', 'Updated', 'Created'],
  },
  {
    name: 'Daniel Brooks',
    role: 'Treasury Manager',
    department: 'Treasury',
    targetCount: 38,
    preferredTypes: ['Payment', 'Account', 'Transaction'],
    preferredActions: ['Approved', 'Updated'],
  },
  {
    name: 'Clara Lindholm',
    role: 'Financial Controller',
    department: 'Financial Control',
    targetCount: 35,
    preferredTypes: ['Account', 'Invoice', 'Purchase Order'],
    preferredActions: ['Approved', 'Rejected', 'Deleted'],
  },
  {
    name: 'Kenji Sato',
    role: 'Procurement Specialist',
    department: 'Procurement',
    targetCount: 31,
    preferredTypes: ['Purchase Order', 'Vendor'],
    preferredActions: ['Created', 'Updated', 'Approved'],
  },
  {
    name: 'Amara Okafor',
    role: 'Senior Accountant',
    department: 'General Ledger',
    targetCount: 28,
    preferredTypes: ['Transaction', 'Account', 'Invoice'],
    preferredActions: ['Updated', 'Created', 'Approved'],
  },
  {
    name: 'Lucas Ferreira',
    role: 'AP Analyst',
    department: 'Accounts Payable',
    targetCount: 24,
    preferredTypes: ['Invoice', 'Expense'],
    preferredActions: ['Created', 'Updated', 'Rejected'],
  },
  {
    name: 'Hannah Gallagher',
    role: 'Compliance Auditor',
    department: 'Internal Audit',
    targetCount: 21,
    preferredTypes: ['Payment', 'Vendor', 'Purchase Order'],
    preferredActions: ['Rejected', 'Deleted', 'Approved'],
  },
  {
    name: 'Tariq Al-Mansoor',
    role: 'Treasury Analyst',
    department: 'Treasury',
    targetCount: 17,
    preferredTypes: ['Payment', 'Transaction', 'Account'],
    preferredActions: ['Created', 'Updated'],
  },
  {
    name: 'Nadia Novak',
    role: 'Vendor Operations',
    department: 'Procurement',
    targetCount: 14,
    preferredTypes: ['Vendor', 'Purchase Order'],
    preferredActions: ['Created', 'Updated', 'Deleted'],
  },
];

const OFFSETS = [
  { label: 'Z', minutes: 0 },
  { label: '+00:00', minutes: 0 },
  { label: '+01:00', minutes: 60 },
  { label: '+05:30', minutes: 330 },
  { label: '+08:00', minutes: 480 },
  { label: '-05:00', minutes: -300 },
  { label: '-04:00', minutes: -240 },
];

const CHANGE_TEMPLATES = {
  Invoice: [
    { field: 'Status', values: ['Draft', 'Pending', 'Approved', 'Scheduled', 'Voided'] },
    { field: 'Due Date', values: ['Dec 15', 'Dec 22', 'Dec 30', 'Jan 10'] },
    { field: 'Terms', values: ['Net 15', 'Net 30', 'Net 45', 'Net 60'] },
    { field: 'Cost Center', values: ['Ops', 'Cloud', 'Facilities', 'Legal'] },
  ],
  Payment: [
    { field: 'Status', values: ['Queued', 'Authorized', 'Released', 'On Hold', 'Cancelled'] },
    { field: 'Approval', values: ['Tier 1', 'Tier 2', 'Dual Sign-Off'] },
    { field: 'Rail', values: ['ACH Batch', 'SEPA', 'Wire'] },
    { field: 'Match', values: ['Unmatched', 'Matched', 'Verified'] },
  ],
  Expense: [
    { field: 'Status', values: ['Submitted', 'In Review', 'Approved', 'Returned', 'Withdrawn'] },
    { field: 'Category', values: ['Travel', 'Software', 'Supplies', 'Training'] },
    { field: 'Receipt', values: ['Pending', 'Verified', 'Needs Info'] },
    { field: 'Cost Center', values: ['Ops', 'Engineering', 'Marketing'] },
  ],
  Account: [
    { field: 'Status', values: ['Active', 'Restricted', 'Pending', 'Closed'] },
    { field: 'Reconcile', values: ['Open', 'In Progress', 'Closed'] },
    { field: 'Owner', values: ['Controller', 'Treasury', 'Dual Sign-Off'] },
    { field: 'Group', values: ['Operating', 'Clearing', 'Reserve'] },
  ],
  Transaction: [
    { field: 'Match', values: ['Unmatched', 'Auto-Matched', 'Verified', 'Flagged'] },
    { field: 'Period', values: ['2026-11', '2026-12', '2027-01'] },
    { field: 'Batch', values: ['Batch 48', 'Batch 49', 'Batch 50'] },
    { field: 'Note', values: ['Clear', 'Timing Gap', 'Ref Mismatch'] },
  ],
  Vendor: [
    { field: 'Status', values: ['Onboarding', 'Active', 'On Hold', 'Inactive'] },
    { field: 'Tax Form', values: ['Pending', 'Verified', 'Renewal Due'] },
    { field: 'Terms', values: ['Net 15', 'Net 30', 'Net 45'] },
    { field: 'Risk', values: ['Standard', 'Elevated', 'Reviewed'] },
  ],
  'Purchase Order': [
    { field: 'Status', values: ['Draft', 'Submitted', 'Approved', 'Partial', 'Closed'] },
    { field: 'Delivery', values: ['Dec 12', 'Dec 19', 'Dec 28'] },
    { field: 'Cost Center', values: ['Ops', 'Cloud', 'Facilities'] },
    { field: 'Approval', values: ['Lead', 'Manager', 'Director'] },
  ],
};

function createRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function pad4(n) {
  return String(n).padStart(4, '0');
}

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/**
 * Format an instant inside 2026-12-01..2026-12-07 using an explicit offset.
 * Keeping UTC hours between 08:00 and 15:30 guarantees both UTC and local dates
 * stay strictly within the 2026-12-01..2026-12-07 window for all chosen offsets.
 */
function formatEventTimestamp(dayNumber, minuteOfWindow, offset) {
  const utcMinutesTotal = 8 * 60 + minuteOfWindow;
  const utcMs = Date.UTC(2026, 11, dayNumber, 0, utcMinutesTotal, Math.floor((minuteOfWindow * 17) % 60));
  const shifted = new Date(utcMs + offset.minutes * 60_000);

  const year = shifted.getUTCFullYear();
  const month = pad2(shifted.getUTCMonth() + 1);
  const day = pad2(shifted.getUTCDate());
  const hours = pad2(shifted.getUTCHours());
  const minutes = pad2(shifted.getUTCMinutes());
  const seconds = pad2(shifted.getUTCSeconds());

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${offset.label}`;
}

function buildChanges(rng, recordType, action) {
  const templates = CHANGE_TEMPLATES[recordType];
  const primary = templates[0];
  const secondary = templates[1 + Math.floor(rng() * (templates.length - 1))];

  if (action === 'Created') {
    return [
      { field: primary.field, before: null, after: primary.values[0] },
      { field: secondary.field, before: null, after: pick(rng, secondary.values) },
    ];
  }

  if (action === 'Deleted') {
    return [
      { field: primary.field, before: primary.values[0], after: 'Archived' },
    ];
  }

  if (action === 'Approved') {
    return [
      { field: primary.field, before: 'Pending', after: 'Approved' },
      { field: secondary.field, before: secondary.values[0], after: secondary.values[1 % secondary.values.length] },
    ];
  }

  if (action === 'Rejected') {
    return [
      { field: primary.field, before: 'Pending', after: 'Rejected' },
      { field: 'Review', before: 'Pending', after: 'Returned' },
    ];
  }

  // Updated
  const beforeIdx = Math.floor(rng() * secondary.values.length);
  const afterIdx = (beforeIdx + 1) % secondary.values.length;
  const changes = [
    {
      field: secondary.field,
      before: secondary.values[beforeIdx],
      after: secondary.values[afterIdx],
    },
  ];
  if (rng() > 0.45) {
    const extra = templates[templates.length - 1];
    const bIdx = Math.floor(rng() * extra.values.length);
    const aIdx = (bIdx + 1) % extra.values.length;
    changes.push({
      field: extra.field,
      before: extra.values[bIdx],
      after: extra.values[aIdx],
    });
  }
  return changes;
}

function buildSummary(action, changes) {
  const first = changes[0];
  if (!first) {
    return action;
  }
  if (action === 'Created') {
    return `${first.field}: ${first.after ?? 'Created'}`;
  }
  if (first.before) {
    return `${first.field}: ${first.before} -> ${first.after ?? 'Updated'}`;
  }
  return `${first.field}: ${first.after ?? action}`;
}

function assignUsersByAffinity(events) {
  const actorRng = createRng(20261209);
  const remaining = new Map(USERS.map((u) => [u.name, u.targetCount]));

  for (const event of events) {
    const candidates = USERS.filter((u) => (remaining.get(u.name) ?? 0) > 0);
    let totalWeight = 0;
    const weights = candidates.map((u) => {
      let weight = remaining.get(u.name) ?? 0;
      if (u.preferredTypes.includes(event.recordType)) {
        weight *= 2.4;
      }
      if (u.preferredActions.includes(event.action)) {
        weight *= 1.6;
      }
      totalWeight += weight;
      return weight;
    });

    let roll = actorRng() * totalWeight;
    let chosen = candidates[candidates.length - 1];
    for (let idx = 0; idx < candidates.length; idx++) {
      roll -= weights[idx];
      if (roll <= 0) {
        chosen = candidates[idx];
        break;
      }
    }

    remaining.set(chosen.name, (remaining.get(chosen.name) ?? 1) - 1);
    event.user = chosen.name;
    event.department = chosen.department;
    event.notes = `${chosen.department} log`;
  }
}

function generateMainDataset() {
  const rng = createRng(20261201);
  const totalEvents = 250;
  const events = [];

  for (let i = 0; i < totalEvents; i++) {
    const id = `EVT-2026-${pad4(i + 1)}`;
    const dayNumber = 1 + (i % 7);
    const minuteOfWindow = Math.floor(rng() * 451);
    const offset = OFFSETS[(i + Math.floor(rng() * OFFSETS.length)) % OFFSETS.length];
    const timestamp = formatEventTimestamp(dayNumber, minuteOfWindow, offset);

    const recordType = RECORD_TYPES[(i + Math.floor(rng() * 2)) % RECORD_TYPES.length];
    const action = ACTIONS[(i + Math.floor(rng() * 2)) % ACTIONS.length];
    const placeholderUser = USERS[i % USERS.length];
    const recordId = String(i);
    const changes = buildChanges(rng, recordType, action);
    const summary = buildSummary(action, changes);

    events.push({
      id,
      timestamp,
      user: placeholderUser.name,
      action,
      recordType,
      recordId,
      summary,
      changes,
      source: 'synthetic',
      department: placeholderUser.department,
      notes: `${placeholderUser.department} log`,
    });
  }

  assignUsersByAffinity(events);

  return {
    datasetName: 'FinOps Audit Trail Dataset',
    synthetic: true,
    periodStart: '2026-12-01',
    periodEnd: '2026-12-07',
    totalEvents: events.length,
    events,
  };
}

function csvEscape(value) {
  const text = value == null ? '' : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvEscape).join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => csvEscape(row[h])).join(','));
  }
  return lines.join('\n') + '\n';
}

function generateCsvSamples() {
  const headers = [
    'id',
    'timestamp',
    'user',
    'action',
    'recordType',
    'recordId',
    'summary',
    'changedField',
    'beforeValue',
    'afterValue',
    'department',
    'notes',
  ];

  const validRows = [
    {
      id: 'IMP-CSV-0001',
      timestamp: '2026-12-05T09:15:00+05:30',
      user: 'User A',
      action: 'Created',
      recordType: 'Invoice',
      recordId: '250',
      summary: 'Status: Draft',
      changedField: 'Status',
      beforeValue: '',
      afterValue: 'Draft',
      department: 'Accounts Payable',
      notes: 'CSV import sample',
    },
    {
      id: 'IMP-CSV-0002',
      timestamp: '2026-12-05T10:30:00Z',
      user: 'User B',
      action: 'Approved',
      recordType: 'Payment',
      recordId: '251',
      summary: 'Status: Pending -> Approved',
      changedField: 'Status',
      beforeValue: 'Pending',
      afterValue: 'Approved',
      department: 'Treasury',
      notes: 'CSV import sample',
    },
    {
      id: 'IMP-CSV-0003',
      timestamp: '2026-12-06T11:45:00-05:00',
      user: 'User C',
      action: 'Updated',
      recordType: 'Expense',
      recordId: '252',
      summary: 'Cost Center: Ops -> Engineering',
      changedField: 'Cost Center',
      beforeValue: 'Ops',
      afterValue: 'Engineering',
      department: 'Financial Control',
      notes: 'CSV import sample',
    },
    {
      id: 'IMP-CSV-0004',
      timestamp: '2026-12-06T14:20:00+08:00',
      user: 'User D',
      action: 'Updated',
      recordType: 'Purchase Order',
      recordId: '253',
      summary: 'Delivery: Dec 12 -> Dec 19',
      changedField: 'Delivery',
      beforeValue: 'Dec 12',
      afterValue: 'Dec 19',
      department: 'Procurement',
      notes: 'CSV import sample',
    },
    {
      id: 'IMP-CSV-0005',
      timestamp: '2026-12-07T08:50:00+01:00',
      user: 'User A',
      action: 'Rejected',
      recordType: 'Vendor',
      recordId: '254',
      summary: 'Status: Pending -> On Hold',
      changedField: 'Status',
      beforeValue: 'Pending',
      afterValue: 'On Hold',
      department: 'Accounts Payable',
      notes: 'CSV import sample',
    },
    {
      id: 'IMP-CSV-0006',
      timestamp: '2026-12-07T13:10:00Z',
      user: 'User C',
      action: 'Deleted',
      recordType: 'Account',
      recordId: '255',
      summary: 'Status: Inactive -> Archived',
      changedField: 'Status',
      beforeValue: 'Inactive',
      afterValue: 'Archived',
      department: 'Financial Control',
      notes: 'CSV import sample',
    },
  ];

  const mixedRows = [
    {
      id: 'IMP-CSV-1001',
      timestamp: '2026-12-05T09:45:00Z',
      user: 'User A',
      action: 'Approved',
      recordType: 'Invoice',
      recordId: '256',
      summary: 'Status: Pending -> Approved, Net 30',
      changedField: 'Status',
      beforeValue: 'Pending',
      afterValue: 'Approved',
      department: 'Accounts Payable',
      notes: 'Valid row with comma in summary',
    },
    {
      id: 'IMP-CSV-1002',
      timestamp: '2026-12-05T11:20:00+05:30',
      user: 'User B',
      action: 'Updated',
      recordType: 'Transaction',
      recordId: '257',
      summary: 'Match: Unmatched -> Verified',
      changedField: 'Match',
      beforeValue: 'Unmatched',
      afterValue: 'Verified',
      department: 'Treasury',
      notes: 'Valid row',
    },
    {
      id: 'IMP-CSV-1001',
      timestamp: '2026-12-05T09:45:00Z',
      user: 'User A',
      action: 'Approved',
      recordType: 'Invoice',
      recordId: '256',
      summary: 'Status: Pending -> Approved',
      changedField: 'Status',
      beforeValue: 'Pending',
      afterValue: 'Approved',
      department: 'Accounts Payable',
      notes: 'Duplicate ID within CSV file',
    },
    {
      id: 'EVT-2026-0001',
      timestamp: '2026-12-02T10:00:00Z',
      user: 'User A',
      action: 'Updated',
      recordType: 'Invoice',
      recordId: '0',
      summary: 'Terms: Net 15 -> Net 30',
      changedField: 'Terms',
      beforeValue: 'Net 15',
      afterValue: 'Net 30',
      department: 'Accounts Payable',
      notes: 'Existing event ID conflict',
    },
    {
      id: 'EVT-2026-0010',
      timestamp: '2026-12-03T12:00:00Z',
      user: 'User C',
      action: 'Approved',
      recordType: 'Payment',
      recordId: '9',
      summary: 'Status: Queued -> Approved',
      changedField: 'Status',
      beforeValue: 'Queued',
      afterValue: 'Approved',
      department: 'Financial Control',
      notes: 'Existing event ID conflict',
    },
    {
      id: 'IMP-CSV-1004',
      timestamp: '2026-12-06T10:00:00Z',
      user: '',
      action: 'Created',
      recordType: 'Expense',
      recordId: '',
      summary: 'Status: Submitted',
      changedField: 'Status',
      beforeValue: '',
      afterValue: 'Submitted',
      department: 'Accounts Payable',
      notes: 'Invalid row: missing user and recordId',
    },
    {
      id: 'IMP-CSV-1005',
      timestamp: '2026-13-45 bad-date',
      user: 'User C',
      action: 'Updated',
      recordType: 'Account',
      recordId: '259',
      summary: 'Status: Active -> Restricted',
      changedField: 'Status',
      beforeValue: 'Active',
      afterValue: 'Restricted',
      department: 'Financial Control',
      notes: 'Invalid row: bad timestamp',
    },
    {
      id: 'IMP-CSV-1006',
      timestamp: '2026-12-06T14:00:00Z',
      user: 'User D',
      action: 'Archived',
      recordType: 'Vendor',
      recordId: '260',
      summary: 'Status: Active -> Inactive',
      changedField: 'Status',
      beforeValue: 'Active',
      afterValue: 'Inactive',
      department: 'Procurement',
      notes: 'Invalid row: unsupported action',
    },
    {
      id: 'IMP-CSV-1007',
      timestamp: '2026-12-07T09:30:00+00:00',
      user: 'User B',
      action: 'Created',
      recordType: 'Cryptocurrency',
      recordId: '261',
      summary: 'Status: Draft',
      changedField: 'Status',
      beforeValue: '',
      afterValue: 'Draft',
      department: 'Treasury',
      notes: 'Invalid row: unsupported recordType',
    },
    {
      id: 'IMP-CSV-1003',
      timestamp: '2026-12-07T12:15:00-04:00',
      user: 'User D',
      action: 'Created',
      recordType: 'Vendor',
      recordId: '258',
      summary: 'Status: Onboarding',
      changedField: 'Status',
      beforeValue: '',
      afterValue: 'Onboarding',
      department: 'Procurement',
      notes: 'Valid row',
    },
  ];

  return {
    validCsv: toCsv(headers, validRows),
    mixedCsv: toCsv(headers, mixedRows),
  };
}

function generateJsonSamples() {
  const validJson = [
    {
      id: 'IMP-JSON-0001',
      timestamp: '2026-12-05T08:40:00Z',
      user: 'User C',
      action: 'Created',
      recordType: 'Invoice',
      recordId: '262',
      summary: 'Status: Draft',
      changes: [{ field: 'Status', before: null, after: 'Draft' }],
      source: 'synthetic',
      department: 'Financial Control',
      notes: 'JSON import sample',
    },
    {
      id: 'IMP-JSON-0002',
      timestamp: '2026-12-05T13:05:00+05:30',
      user: 'User B',
      action: 'Approved',
      recordType: 'Payment',
      recordId: '263',
      summary: 'Status: Queued -> Approved',
      changes: [{ field: 'Status', before: 'Queued', after: 'Approved' }],
      source: 'synthetic',
      department: 'Treasury',
      notes: 'JSON import sample',
    },
    {
      id: 'IMP-JSON-0003',
      timestamp: '2026-12-06T09:50:00-05:00',
      user: 'User D',
      action: 'Updated',
      record_type: 'Purchase Order',
      record_id: '264',
      summary: 'Cost Center: Ops -> Cloud',
      changes: [{ field: 'Cost Center', before: 'Ops', after: 'Cloud' }],
      source: 'synthetic',
      department: 'Procurement',
      notes: 'JSON import sample (snake_case)',
    },
    {
      id: 'IMP-JSON-0004',
      timestamp: '2026-12-06T15:10:00+01:00',
      user: 'User A',
      action: 'Rejected',
      recordType: 'Expense',
      recordId: '265',
      summary: 'Receipt: Pending -> Needs Info',
      changes: [{ field: 'Receipt', before: 'Pending', after: 'Needs Info' }],
      source: 'synthetic',
      department: 'Accounts Payable',
      notes: 'JSON import sample',
    },
    {
      id: 'IMP-JSON-0005',
      timestamp: '2026-12-07T10:25:00+08:00',
      user: 'User C',
      action: 'Updated',
      record_type: 'Vendor',
      record_id: '266',
      summary: 'Tax Form: Pending -> Verified',
      changes: [{ field: 'Tax Form', before: 'Pending', after: 'Verified' }],
      source: 'synthetic',
      department: 'Financial Control',
      notes: 'JSON import sample (snake_case)',
    },
    {
      id: 'IMP-JSON-0006',
      timestamp: '2026-12-07T14:00:00Z',
      user: 'User B',
      action: 'Updated',
      recordType: 'Transaction',
      recordId: '267',
      summary: 'Period: 2026-11 -> 2026-12',
      changes: [{ field: 'Period', before: '2026-11', after: '2026-12' }],
      source: 'synthetic',
      department: 'Treasury',
      notes: 'JSON import sample',
    },
  ];

  const mixedJson = [
    {
      id: 'IMP-JSON-1001',
      timestamp: '2026-12-05T10:15:00Z',
      user: 'User A',
      action: 'Created',
      recordType: 'Invoice',
      recordId: '268',
      summary: 'Status: Draft',
      changes: [{ field: 'Status', before: null, after: 'Draft' }],
      source: 'synthetic',
      department: 'Accounts Payable',
      notes: 'Valid row',
    },
    {
      id: 'IMP-JSON-1002',
      timestamp: '2026-12-05T12:30:00+05:30',
      user: 'User C',
      action: 'Updated',
      record_type: 'Account',
      record_id: '269',
      summary: 'Reconcile: Open -> Closed',
      changes: [{ field: 'Reconcile', before: 'Open', after: 'Closed' }],
      source: 'synthetic',
      department: 'Financial Control',
      notes: 'Valid snake_case row',
    },
    {
      id: 'IMP-JSON-1001',
      timestamp: '2026-12-05T10:15:00Z',
      user: 'User A',
      action: 'Created',
      recordType: 'Invoice',
      recordId: '268',
      summary: 'Status: Draft',
      changes: [{ field: 'Status', before: null, after: 'Draft' }],
      source: 'synthetic',
      department: 'Accounts Payable',
      notes: 'Duplicate ID within JSON file',
    },
    {
      id: 'EVT-2026-0002',
      timestamp: '2026-12-02T11:00:00Z',
      user: 'User B',
      action: 'Approved',
      recordType: 'Payment',
      recordId: '1',
      summary: 'Status: Queued -> Approved',
      changes: [{ field: 'Status', before: 'Queued', after: 'Approved' }],
      source: 'synthetic',
      department: 'Treasury',
      notes: 'Existing event ID conflict',
    },
    {
      id: 'EVT-2026-0015',
      timestamp: '2026-12-03T13:30:00Z',
      user: 'User D',
      action: 'Updated',
      recordType: 'Transaction',
      recordId: '14',
      summary: 'Match: Unmatched -> Auto-Matched',
      changes: [{ field: 'Match', before: 'Unmatched', after: 'Auto-Matched' }],
      source: 'synthetic',
      department: 'Procurement',
      notes: 'Existing event ID conflict',
    },
    {
      id: '',
      timestamp: '2026-12-06T09:00:00Z',
      user: 'User D',
      action: 'Created',
      recordType: 'Expense',
      recordId: '271',
      summary: 'Status: Submitted',
      changes: [{ field: 'Status', before: null, after: 'Submitted' }],
      source: 'synthetic',
      notes: 'Invalid row: missing id',
    },
    {
      id: 'IMP-JSON-1006',
      timestamp: 'not-a-timestamp',
      user: 'User C',
      action: 'Updated',
      recordType: 'Account',
      recordId: '272',
      summary: 'Status: Active -> Restricted',
      changes: [{ field: 'Status', before: 'Active', after: 'Restricted' }],
      source: 'synthetic',
      notes: 'Invalid row: bad timestamp',
    },
    {
      id: 'IMP-JSON-1007',
      timestamp: '2026-12-06T14:45:00Z',
      user: 'User A',
      action: 'Transferred',
      recordType: 'Vendor',
      recordId: '273',
      summary: 'Status: Active -> Inactive',
      changes: [{ field: 'Status', before: 'Active', after: 'Inactive' }],
      source: 'synthetic',
      notes: 'Invalid row: unsupported action',
    },
    {
      id: 'IMP-JSON-1008',
      timestamp: '2026-12-07T09:15:00Z',
      user: 'User B',
      action: 'Created',
      recordType: 'Payroll',
      recordId: '274',
      summary: 'Status: Draft',
      changes: [{ field: 'Status', before: null, after: 'Draft' }],
      source: 'synthetic',
      notes: 'Invalid row: unsupported recordType',
    },
    {
      id: 'IMP-JSON-1003',
      timestamp: '2026-12-07T11:55:00+00:00',
      user: 'User D',
      action: 'Approved',
      recordType: 'Purchase Order',
      recordId: '270',
      summary: 'Status: Submitted -> Approved',
      changes: [{ field: 'Status', before: 'Submitted', after: 'Approved' }],
      source: 'synthetic',
      department: 'Procurement',
      notes: 'Valid row',
    },
  ];

  return { validJson, mixedJson };
}

mkdirSync(DATA_DIR, { recursive: true });

const dataset = generateMainDataset();
const { validCsv, mixedCsv } = generateCsvSamples();
const { validJson, mixedJson } = generateJsonSamples();

writeFileSync(resolve(DATA_DIR, 'audit-events.json'), JSON.stringify(dataset, null, 2) + '\n', 'utf8');
writeFileSync(resolve(DATA_DIR, 'valid.csv'), validCsv, 'utf8');
writeFileSync(resolve(DATA_DIR, 'mixed.csv'), mixedCsv, 'utf8');
writeFileSync(resolve(DATA_DIR, 'valid.json'), JSON.stringify(validJson, null, 2) + '\n', 'utf8');
writeFileSync(resolve(DATA_DIR, 'mixed.json'), JSON.stringify(mixedJson, null, 2) + '\n', 'utf8');

console.log(`Generated ${dataset.totalEvents} audit events and 4 sample import fixtures in ${DATA_DIR}`);
