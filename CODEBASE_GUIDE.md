# Codebase Guide (OJT Viva Reference)

This guide explains the **FinOps Audit Trail Visualization** codebase in clear language so you can walk through any file, concept, or architectural choice during your OJT viva.

---

## 1. Project Folder Structure

```text
OJT FINAL/
├── public/
│   └── data/
│       ├── audit-events.json   # 250 synthetic baseline events (9 fictional users, IDs 0–249, 1–7 Dec 2026)
│       ├── valid.csv           # 6 valid CSV import rows (User A–User D)
│       ├── mixed.csv           # 10 CSV rows (3 eligible, 1 duplicate, 2 conflict, 4 invalid)
│       ├── valid.json          # 6 valid JSON records (User A–User D, camelCase + snake_case)
│       └── mixed.json          # 10 JSON records (3 eligible, 1 duplicate, 2 conflict, 4 invalid)
├── scripts/
│   └── generate-data.mjs       # Deterministic seeded generator (Mulberry32) for dataset & fixtures
├── src/
│   ├── main.tsx                # Entry point: mounts React <App /> into index.html
│   ├── App.tsx                 # Top-level state controller, view routing & modal/toast orchestration
│   ├── types.ts                # TypeScript interfaces and literal union types
│   ├── logic.ts                # Pure data pipeline: parsing, validation, filtering, users, import, export
│   ├── components.tsx          # AppSidebar, EditorialHeader, OverviewSummary, UsersActivityView, FilterBar, BulkActionBar, ActivityFeed, RowContextMenu
│   ├── modals.tsx              # HybridModal, ImportCenterModal, ExportCenterModal, RemoveSelectedModal
│   └── style.css               # Warm Cream / Forest Green / Muted Orange design system & responsive layout
├── tests/
│   ├── logic.test.ts           # Vitest unit & logic tests (41 tests)
│   └── e2e.spec.ts             # Playwright end-to-end browser tests (5 specs)
├── index.html                  # HTML5 shell with inline SVG favicon, Google Fonts, and <div id="root">
├── package.json                # Dependencies and npm scripts
├── tsconfig.json               # Strict TypeScript compiler configuration
├── vite.config.ts              # Vite + Vitest configuration
└── playwright.config.ts        # Playwright E2E configuration
```

---

## 2. Purpose of Every Important File

| File | Responsibility | Connects To |
|---|---|---|
| `index.html` | Single HTML document loading fonts, Forest/Orange SVG favicon, and `<div id="root">`. | Loads `src/main.tsx`. |
| `src/main.tsx` | Calls React 19 `createRoot(...).render(<App />)` and imports `style.css`. | Renders `App.tsx`. |
| `src/types.ts` | Defines exact TypeScript shapes (`AuditEvent`, `FilterState`, `ImportSummary`, `WorkspaceView`, etc.). | Imported across `logic.ts`, `App.tsx`, `components.tsx`, `modals.tsx`, `logic.test.ts`. |
| `src/logic.ts` | Pure TypeScript business logic with zero React imports. | Called by `App.tsx`, `components.tsx`, `modals.tsx`, `tests/logic.test.ts`. |
| `src/App.tsx` | Owns React state (`dataset`, `activeView`, `filters`, `filtersPanelOpen`, `starredIds`, `selectionMode`, `selectedIds`, `expandedIds`, `lastRemoval`, modals) and derives memoized views. | Renders `components.tsx` + `modals.tsx`, calls `logic.ts`. |
| `src/components.tsx` | Renders the 6-item sidebar (`AppSidebar`), header (`EditorialHeader`), Overview Bento (`OverviewSummary`), `UsersActivityView`, `FilterBar`, `BulkActionBar`, ledger timeline (`ActivityFeed` / `EventEntry`), and `RowContextMenu`. | Controlled by `App.tsx`. |
| `src/modals.tsx` | Renders `HybridModal`, the 3-step `ImportCenterModal`, filtered/selected `ExportCenterModal`, and `RemoveSelectedModal`. | Controlled by `App.tsx`, calls `logic.ts`. |
| `src/style.css` | Defines the Warm Cream (`#F4F0E6`), Forest Green (`#244B3C`), Muted Orange (`#D58A4A`), and Warm White (`#FFFEFA`) system, Newsreader/Inter/JetBrains Mono typography, motion, and responsive breakpoints. | Imported by `main.tsx`. |
| `scripts/generate-data.mjs` | Uses a seeded PRNG (Mulberry32) so re-running `npm.cmd run generate-data` regenerates the deterministic dataset and import fixtures. | Writes `public/data/*`. |

---

## 3. Beginner Guide to React & TypeScript Used Here

### React Components, Props, State, Effects, and Memoization
- **Components:** Reusable UI functions returning JSX (for example `FilterBar`, `OverviewSummary`, or `EventEntry`). Shared small helpers like `SearchIcon`, `FilterChipsList`, and `ImportOutcomeStats` keep markup readable without splitting into dozens of tiny files.
- **Props:** Read-only inputs passed from `App.tsx` down to child components along with event callbacks (`onUpdateFilters`, `onToggleStar`, `onOpenExportCenter`).
- **State (`useState`):** `App.tsx` holds interactive session state such as `activeView` (`'overview' | 'audit-trail' | 'starred' | 'users'`), `filters`, `starredIds`, `selectionMode`, `selectedIds`, and modal visibility (`closeAllModals` resets modals cleanly).
- **Side Effects (`useEffect`):** Loads `/data/audit-events.json` on startup (`App.tsx`), saves/reads `starredIds` in `localStorage`, and manages keyboard/focus listeners inside `HybridModal` and `RowContextMenu`.
- **Memoization (`useMemo`):** Caches derived collections (`filteredEvents`, `starredViewEvents`, `dateGroups`, user directory summaries) so unchanged inputs avoid unnecessary work.

### TypeScript Interfaces & Union Types (`src/types.ts`)
- **Union types (`RecordType`, `AuditAction`, `WorkspaceView`):** Restrict strings to valid domain sets so typos fail at compile time (`tsc --noEmit`).
- **Interfaces (`AuditEvent`, `FilterState`, `ImportSummary`, `VersionedJsonExport`):** Guarantee consistent shapes across components and pure helpers.

#### `AuditEvent` Shape
| Field | Type | Purpose |
|---|---|---|
| `id` | `string` | Unique event ID (e.g. `EVT-2026-0001`), used for `Set`-based duplicate/conflict checks. |
| `timestamp` | `string` | Verbatim ISO-8601 timestamp validated for calendar correctness via `isValidIsoTimestamp`. |
| `user` | `string` | User name shown in timeline cards and `Users & Activity` summaries. |
| `action` | `AuditAction` | One of `Created`, `Updated`, `Approved`, `Rejected`, `Deleted`. |
| `recordType` | `RecordType` | One of `Invoice`, `Payment`, `Expense`, `Account`, `Transaction`, `Vendor`, `Purchase Order`. |
| `recordId` | `string` | Target financial record identifier (`0`–`249` in baseline data). |
| `summary` | `string` | Short summary rendered directly in each feed entry. |
| `changes` | `FieldChange[]` | List of `{ field, before?, after? }` shown inside expandable row drawers. |
| `source` | `'synthetic' \| 'simulated-import'` | Indicates whether the record came from baseline data or an in-memory CSV/JSON import. |
| `department` / `notes` | `string` (optional) | Optional metadata displayed in expanded details and user cards. |

---

## 4. How the Data Pipeline Works (`SOURCE → NORMALIZATION → VALIDATION → PROCESSING → EXPORT`)

### Step 1 — Source (`loadAuditDataset`, `validateDatasetPayload`)
- `App.tsx` fetches `/data/audit-events.json`.
- `validateDatasetPayload(raw)` verifies `synthetic === true`, metadata strings, `events` array, required text fields, strict ISO timestamp validity (`isValidIsoTimestamp`), allowed enums, and valid `changes` items before storing data in React state.

### Step 2 — Normalization (`parseCsvText`, `parseImportSource`, `normalizeImportRecord`)
- **CSV parsing (`parseCsvText`):** Reads character-by-character so quoted commas and multi-line strings stay intact, strips UTF-8 BOM (`\uFEFF`), unescapes `""`, and rejects unclosed/stray quotes.
- **Prototype-safe CSV row building (`parseImportSource`):** Stores parsed CSV columns in `Object.create(null)` and skips `FORBIDDEN_RAW_KEYS` (`__proto__`, `constructor`, `prototype`), while `hasOwn(...)` checks guard alias lookups.
- **JSON parsing & normalization:** Accepts arrays `[...]` or `{ events / records }` envelopes, normalizes `camelCase` and `snake_case` aliases, preserves verbatim `timestamp`, and defaults missing department/role cleanly via `getUserProfile` for imported users such as `User A`–`User D`.

### Step 3 — Validation (`isValidIsoTimestamp`, `isSensitiveFieldName`, `validateImportCandidate`)
- Rejects missing `id`, `user`, `recordId`, or `summary`.
- `isValidIsoTimestamp` checks ISO syntax and calendar validity (rejecting date rollovers such as `2026-02-31`).
- Enforces `AUDIT_ACTION_SET` and `RECORD_TYPE_SET`.
- `isSensitiveFieldName` blocks sensitive change field names (such as `password`, `account_number`, `card_number`, `api_key`, `auth_token`) and rejects non-primitive `before`/`after` objects/arrays.

### Step 4 — Processing (`Map` and `Set` Hash Tables)
Using `Set` and `Map` keeps ID checks at **$O(1)$ average lookup time**:
- **`Set`:** `RECORD_TYPE_SET`, `AUDIT_ACTION_SET`, `starredIds`, `existingIds` (conflicts), `seenInFile` (in-file duplicates), and `selectedIds`.
- **`Map`:** `countByField`, `groupEventsByDate` (`Today`, `Yesterday`, or formatted date via `new Date()`), and `buildUserDirectorySummaries`.

### Step 5 — Import Workflow (`previewImportData`, `applyImportSummary`)
1. **Preview (`previewImportData`):** Read-only pass classifying every row into `invalid` → `conflict` → `duplicate` → `imported` (eligible), ensuring `imported + skipped === totalRows`.
2. **Confirm (`ImportCenterModal`):** Shows eligible vs. skipped counts and requires checking the simulated-import confirmation checkbox.
3. **Simulated Apply (`applyImportSummary`):** Re-checks current dataset IDs against a `Set` to block repeat-import duplicates and prepends newly imported records so they appear immediately in `Overview`, `Audit Trail`, `Users & Activity`, and `Export Center`.

### Step 6 — Safe Export (`resolveAllowedExportFields`, `neutralizeCsvFormula`, `escapeCsvCell`, `buildCsvExport`, `buildJsonExport`)
- **Explicit Allowlist:** Only fields listed in `EXPORT_FIELDS` can be exported, in deterministic column order.
- **CSV Safety:** `neutralizeCsvFormula` prefixes values starting with `=`, `+`, `-`, `@` (even after leading whitespace) with `'`; `escapeCsvCell` applies RFC 4180 CSV quoting.
- **Versioned JSON:** `buildJsonExport` writes `{ schemaVersion: "1.0", exportFormat: "finance-ops-audit-trail-json", exportedAt, synthetic: true, recordCount, fields, records }`.
- **Download:** `triggerBrowserDownload` creates a `Blob` URL, clicks a temporary `<a download>` element, and revokes the URL safely after a timeout.

---

## 5. Testing Approach

- **Vitest (`tests/logic.test.ts` — 41 tests):** Verifies all 250 dataset invariants, ISO timestamp calendar validation, CSV quote/prototype-header edge cases, dynamic date grouping, sorting, combined filtering, `localStorage` fallback, read-only import preview vs. simulated apply, repeat-import blocking, formula neutralization, allowlisted exports, user directory summaries, and filter chips.
- **Playwright (`tests/e2e.spec.ts` — 5 specs):** Exercises live Chrome flows across `Overview`, `Audit Trail`, search/filters, explicit selection mode + undo removal, `Starred Events` persistence + synced `Export Center` sidebar badge, `Users & Activity` (including `User A`–`User D` after import), CSV/JSON import/export downloads, desktop/mobile responsiveness, and zero runtime console/page errors.

---

## 6. Quick Viva Reference: Key Functions

| Function | File | Input → Output | Plain-English Purpose |
|---|---|---|---|
| `validateDatasetPayload(raw)` | `logic.ts` | `unknown` → `AuditDataset` | Validates baseline JSON metadata, enums, changes, and strict ISO timestamps. |
| `parseCsvText(text)` | `logic.ts` | `string` → `string[][]` | Parses RFC 4180 CSV character-by-character and rejects malformed quotes. |
| `getDynamicDateLabel(ts, now)` | `logic.ts` | `string, Date` → `string` | Computes `"Today"`, `"Yesterday"`, or date using `new Date()`. |
| `filterEvents(events, filters, starred)` | `logic.ts` | `AuditEvent[], FilterState, Set` → `AuditEvent[]` | Applies search, dropdowns, date bounds, and starred filtering together. |
| `groupEventsByDate(events, now)` | `logic.ts` | `AuditEvent[], Date` → `DateGroup[]` | Sorts newest-first and groups into sticky date sections. |
| `buildUserDirectorySummaries(events)` | `logic.ts` | `AuditEvent[]` → `UserDirectorySummary[]` | Aggregates per-user totals, shares, action counts, and latest timestamps. |
| `previewImportData(text, fmt, ids)` | `logic.ts` | `string, 'csv'\|'json', Set` → `ImportPreviewResult` | Read-only validation and duplicate/conflict classification. |
| `applyImportSummary(events, summary)` | `logic.ts` | `AuditEvent[], ImportSummary` → `{ nextEvents, appliedSummary }` | Appends eligible records immutably and guards against repeat IDs. |
| `buildCsvExport(events, fields)` | `logic.ts` | `AuditEvent[], ExportFieldKey[]` → `string` | Builds allowlisted, formula-safe, RFC 4180 CSV text. |
| `buildJsonExport(events, fields)` | `logic.ts` | `AuditEvent[], ExportFieldKey[]` → `string` | Builds versioned `1.0` JSON export output. |
