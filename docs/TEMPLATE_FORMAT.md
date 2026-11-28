# Audit Trail Template Format Specification (Schema v1.0)

This document defines the supported **JSON** and **UTF-8 CSV** template formats for Project G491 import preview and dry-run apply, along with validation rules, duplicate/conflict semantics, and verbatim test fixture examples.

## 1. Schema Versioning Notes

- **Supported version:** `"1.0"` (`SUPPORTED_TEMPLATE_SCHEMA_VERSION`).
- **JSON templates** must include a top-level `"schemaVersion": "1.0"` string. Any missing, non-string, or unsupported version (e.g., `"2.0"`) is rejected during **Import Preview** before any row processing or writes occur.
- **CSV templates** do not carry an inline version header; they are parsed as UTF-8 RFC 4180 CSV under Schema v1.0 header rules (any leading UTF-8 BOM is stripped automatically).

## 2. Envelope & Header Structure

### JSON Envelope (`TemplateEnvelope`)
A JSON template root must be a plain object with three properties:
- `schemaVersion`: `"1.0"`
- `declaredFields`: string array containing all 7 required fields (plus any optional fields)
- `records`: array of event record objects

### UTF-8 CSV Header Row
- Must be RFC 4180-compliant UTF-8 text (supports quoted fields, escaped quotes `""`, embedded commas, and embedded newlines).
- The first row must include every required field name in its header list. Rows whose column count differs from the header row produce a template-level validation error.

## 3. Field Reference & Validation Rules

| Field | Required | Format & Validation Rules |
|---|---|---|
| `eventId` | Yes | Non-empty string. Used for intra-file duplicate detection and existing-record conflict checks. |
| `occurredAt` | Yes | Strict ISO-8601 timestamp with explicit timezone (`Z` or `±HH:MM`, e.g. `2026-10-16T09:15:00Z` or `2026-10-16T10:30:00+05:30`). Invalid calendar dates (e.g. `2026-02-30`) are rejected. |
| `actor` | Yes | Non-empty string identifying the operator or system account. |
| `action` | Yes | Case-insensitive enum matching one of: `CREATE`, `UPDATE`, `APPROVE`, `REJECT`, `VOID`, `RECONCILE`. |
| `entityType` | Yes | Case-insensitive enum matching one of: `INVOICE`, `PAYMENT`, `LEDGER_ENTRY`, `RECONCILIATION`, `VENDOR_ACCOUNT`. |
| `entityId` | Yes | Non-empty string identifying the target financial entity. |
| `changedFields` | Yes | Must contain at least one field name. Represented as a `string[]` array in JSON, or a comma-separated quoted string (e.g. `"status,approvalState"`) in CSV. |
| `changeSummary` | No | Optional human-readable summary string. Auto-generated from `action`, `entityType`, `entityId`, and `changedFields` if omitted. |

## 4. Row Statuses, Conflict Policy & Outcome Reconciliation

During **Read-Only Import Preview** (`previewTemplateImport`), zero writes occur and every row receives one deterministic status:

1. **`valid`** (`proposedAction: "import"`): Passes all required-field, enum, and timestamp checks, with a unique `eventId`.
2. **`invalid`** (`proposedAction: "reject"`): Fails one or more field checks; `errors[]` lists every per-field failure.
3. **`duplicate`** (`proposedAction: "skip"`): Valid fields, but its `eventId` already appeared in an earlier row of the same file (`conflictReference` points to the first row).
4. **`conflict`** (`proposedAction: "skip"`): Valid fields, but its `eventId` already exists in the loaded audit trail (**default policy: skip** with explanation).

When the operator explicitly checks the confirmation box and runs **Apply**:
- Only **`valid`** rows are sent to the adapter (`applyConfirmedEvents`).
- `duplicate`, `conflict`, and `invalid` rows are never written and appear in the **Import Result** with reconciled totals (`imported + skipped + duplicate + conflict + invalid === total`).
- If the apply endpoint returns a permission/availability error, writes halt, valid rows are recorded as `skipped`, and the preview remains visible for diagnosis.

## 5. Verbatim Template Examples (from `SAMPLE_TEMPLATES`)

### Valid JSON Example (`validJson`)
All 2 rows pass validation and are proposed for import:

```json
{
  "schemaVersion": "1.0",
  "declaredFields": [
    "eventId",
    "occurredAt",
    "actor",
    "action",
    "entityType",
    "entityId",
    "changedFields",
    "changeSummary"
  ],
  "records": [
    {
      "eventId": "EVT-90001",
      "occurredAt": "2026-10-16T09:15:00Z",
      "actor": "a.sharma@finops.internal",
      "action": "APPROVE",
      "entityType": "INVOICE",
      "entityId": "INV-4401",
      "changedFields": [
        "approvalState",
        "status"
      ],
      "changeSummary": "Invoice approval state updated"
    },
    {
      "eventId": "EVT-90002",
      "occurredAt": "2026-10-16T10:30:00+05:30",
      "actor": "m.chen@finops.internal",
      "action": "RECONCILE",
      "entityType": "RECONCILIATION",
      "entityId": "REC-8812",
      "changedFields": [
        "matchStatus"
      ],
      "changeSummary": "Period reconciliation matched"
    }
  ]
}
```

### Mixed Valid / Conflict / Duplicate / Invalid CSV Example (`mixedCsv`)
Demonstrates: Row 1 `valid` (`EVT-91001`), Row 2 `conflict` (`EVT-01000` already in ledger -> skip), Row 3 `duplicate` (`EVT-91001` repeats Row 1 -> skip), Row 4 `invalid` (`EVT-91002` bad timestamp, missing actor, bad enums, empty `changedFields` -> reject), Row 5 `valid` (`EVT-91003`):

```csv
eventId,occurredAt,actor,action,entityType,entityId,changedFields,changeSummary
EVT-91001,2026-10-16T08:00:00Z,a.sharma@finops.internal,APPROVE,INVOICE,INV-5010,"status,approvalState",Approved invoice batch
EVT-01000,2026-10-15T12:00:00Z,r.patel@finops.internal,UPDATE,PAYMENT,PAY-1000,settlementStatus,Conflicts with existing EVT-01000
EVT-91001,2026-10-16T08:05:00Z,a.sharma@finops.internal,APPROVE,INVOICE,INV-5010,status,Duplicate of row 1 in file
EVT-91002,not-a-timestamp,,BAD_ACTION,UNKNOWN_ENTITY,ENT-999,,Invalid timestamp + missing actor + bad enums
EVT-91003,2026-10-16T11:45:00-05:00,s.okafor@finops.internal,CREATE,VENDOR_ACCOUNT,VEN-3021,"bankVerificationStatus,accountState",New vendor verified
```

### Mixed Valid / Conflict / Duplicate / Invalid JSON Example (`mixedJson`)
Demonstrates 1 `valid`, 1 `conflict`, 1 `duplicate`, and 1 `invalid` record:

```json
{
  "schemaVersion": "1.0",
  "declaredFields": [
    "eventId",
    "occurredAt",
    "actor",
    "action",
    "entityType",
    "entityId",
    "changedFields",
    "changeSummary"
  ],
  "records": [
    {
      "eventId": "EVT-92001",
      "occurredAt": "2026-10-16T12:00:00Z",
      "actor": "l.dubois@finops.internal",
      "action": "UPDATE",
      "entityType": "LEDGER_ENTRY",
      "entityId": "LED-2040",
      "changedFields": [
        "postingPeriod"
      ],
      "changeSummary": "Valid ledger posting update"
    },
    {
      "eventId": "EVT-01000",
      "occurredAt": "2026-10-15T12:00:00Z",
      "actor": "m.chen@finops.internal",
      "action": "APPROVE",
      "entityType": "INVOICE",
      "entityId": "INV-1000",
      "changedFields": [
        "status"
      ],
      "changeSummary": "Existing record conflict"
    },
    {
      "eventId": "EVT-92001",
      "occurredAt": "2026-10-16T12:05:00Z",
      "actor": "l.dubois@finops.internal",
      "action": "UPDATE",
      "entityType": "LEDGER_ENTRY",
      "entityId": "LED-2040",
      "changedFields": [
        "postingPeriod"
      ],
      "changeSummary": "Intra-file duplicate"
    },
    {
      "eventId": "",
      "occurredAt": "invalid-date",
      "actor": "m.chen@finops.internal",
      "action": "VOID",
      "entityType": "PAYMENT",
      "entityId": "PAY-999",
      "changedFields": []
    }
  ]
}
```

### Malformed JSON Example (`malformedJson`)
Rejected at template parse time (`"Malformed JSON: unable to parse template file."`):

```text
{ "schemaVersion": "1.0", "records": [ { broken json 
```

### Unsupported Schema Version Example (`unsupportedVersionJson`)
Rejected before row validation (`"Unsupported schemaVersion \"2.0\". Expected \"1.0\"."`):

```json
{
  "schemaVersion": "2.0",
  "declaredFields": [
    "eventId"
  ],
  "records": []
}
```
