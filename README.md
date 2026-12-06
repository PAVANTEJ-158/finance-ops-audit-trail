# FinOps Audit Trail Visualization

A client-side **FinOps Audit Trail Visualization** application built with **React 19, TypeScript 5.7, Vite 6, plain CSS, Vitest, and Playwright**.

> **Local Session Scope:** This application runs **100% in the browser** with no backend, database, authentication, or live financial APIs. It ships with 250 baseline synthetic events across 9 fictional finance operations users (`Maya Patel`, `Daniel Brooks`, `Clara Lindholm`, `Kenji Sato`, `Amara Okafor`, `Lucas Ferreira`, `Hannah Gallagher`, `Tariq Al-Mansoor`, and `Nadia Novak` — numeric Record IDs `0`–`249`, dated `2026-12-01` through `2026-12-07`) plus 4 sample import fixtures (`public/data/valid.csv`, `valid.json`, `mixed.csv`, `mixed.json`) that use generic demonstration identities (`User A`–`User D`).

---

## Key Features

- **Warm Botanical Workspace & Responsive Shell:**
  - Opens in **Overview** by default and pairs a collapsible Forest Green (`#244B3C`) fixed-rail left sidebar (`Overview`, `Audit Trail`, `Starred Events`, `Users & Activity`, `Import Center`, `Export Center`) with Warm Cream (`#F4F0E6`), Warm White (`#FFFEFA`), and Muted Orange (`#D58A4A`) accents.
  - Supports collapsed (`72px`), hover/focus-expanded (`252px`), and pinned-open sidebar states on desktop plus a horizontal navigation strip on narrow mobile viewports (`<= 900px`).
  - Sidebar footer summary tracks `Total Events`, `Starred`, `Users`, and `Window Days`.
- **Overview Bento Intelligence:**
  - Asymmetric workspace summary showing `Total Events`, interactive `Approved` / `Updated` / `Rejected` / `Created` / `Deleted` tiles, a clickable **Daily Activity Trend** bar chart, clickable **User Activity** bars, **Record Types** distribution pills, and a **Latest Event** card.
  - Selecting any Overview breakdown filters the dataset and displays active filter chips with one-click deep linking into **Audit Trail**.
- **Audit Trail Timeline & Explicit Selection Mode:**
  - Chronological ledger grouped under sticky date headers (`Today`, `Yesterday`, and earlier formatted dates) with expandable event drawers displaying `Event ID`, verbatim `Original Timestamp`, `Department`, `Source`, `Notes`, and before/after field diffs.
  - Explicit **Select Records** toolbar button (plus touch long-press on mobile cards and per-day group selection) activates checkboxes and a contextual **Bulk Action Bar** for **Export Selected** or **Remove Selected** (confirmation modal + session-level **Undo**).
- **Search, Progressive Filters & Filter Chips:**
  - Instant keyword search across user, record ID, summary, department, and changed fields.
  - Collapsible `Filters` panel (`User`, `Action`, `Record Type`, `From Date`, `To Date`, `Starred Only`, `Clear All`) with interactive removable filter chips.
- **Starred Events & Users & Activity Directory:**
  - Bookmark events via each row's star button or right-click context menu, persisted in `localStorage` and reviewed in **Starred Events** (with the sidebar **Export Center** badge reflecting the active feed count).
  - **Users & Activity** displays searchable, department-filterable, sortable user cards (including imported `User A`–`User D` records) with action counts and one-click **Filter Audit Trail** links.
- **Import Center & Export Center:**
  - Drag-and-drop or browse `.csv` and `.json` files (max 2 MB) through a 3-step workflow: **Preview** (read-only) → **Confirm** → **Simulated Apply**.
  - Normalizes `camelCase`/`snake_case` keys, enforces strict ISO calendar validation (`isValidIsoTimestamp`), ignores special prototype keys (`__proto__`, `constructor`, `prototype`) in CSV headers, blocks sensitive change field names, and classifies `Duplicate` (in-file) and `Conflict` (existing ID) rows.
  - Exports filtered or selected records as allowlisted, formula-neutralized (`=`, `+`, `-`, `@`) RFC 4180 **CSV** or versioned **JSON (`schemaVersion: "1.0"`)**.

---

## Technology Stack

- **HTML5 & CSS3** — Warm Cream (`#F4F0E6`), Forest Green (`#244B3C`), Muted Orange (`#D58A4A`), Warm White (`#FFFEFA`), Newsreader / Inter / JetBrains Mono typography, `8px`–`16px` surface radii, and `prefers-reduced-motion` support
- **TypeScript 5.7** — Strict compiler checks, pure data pipeline in `src/logic.ts` with `Map` and `Set` lookups
- **React 19** — Component UI using `useState`, `useEffect`, `useMemo`, and `useRef`
- **Vite 6** — Dev server and production bundler
- **Vitest 3** — Unit and logic integration tests (`tests/logic.test.ts`)
- **Playwright** — End-to-end browser tests (`tests/e2e.spec.ts`)

---

## Installation & Commands

> **Windows PowerShell note:** If PowerShell execution policy blocks `npm` or `npx`, use `npm.cmd` and `npx.cmd`.

```bash
# Install dependencies
npm.cmd install

# Run development server
npm.cmd run dev

# Type-check (tsc --noEmit)
npm.cmd run typecheck

# Run unit tests (41 tests in tests/logic.test.ts)
npm.cmd test

# Run Playwright E2E tests (5 specs in tests/e2e.spec.ts)
npm.cmd run test:e2e

# Build production bundle
npm.cmd run build

# Regenerate deterministic synthetic dataset and sample import fixtures
npm.cmd run generate-data
```

---

## Project Structure, Entry Points & Audit Event Shape

### Folder Structure
- `index.html` → `src/main.tsx` → `src/App.tsx`: HTML entry point mounts React 19 `<App />`, loads Google Fonts + `src/style.css`, and fetches `/data/audit-events.json`.
- `src/types.ts`: TypeScript interfaces and literal union types (`AuditEvent`, `AuditDataset`, `FilterState`, `ImportSummary`, `WorkspaceView`).
- `src/logic.ts`: Pure TypeScript processing functions (CSV/JSON parsing, schema/timestamp validation, filtering, grouping, user summaries, import reconciliation, and safe CSV/JSON export).
- `src/components.tsx`: Main workspace UI components — `AppSidebar` (6 destinations + footer summary), `EditorialHeader`, `OverviewSummary` (KPIs & charts), `UsersActivityView`, `FilterBar`, `BulkActionBar`, `ActivityFeed` / `EventEntry`, and `RowContextMenu`.
- `src/modals.tsx`: Modal workflows — `HybridModal`, 3-step `ImportCenterModal`, `ExportCenterModal`, and `RemoveSelectedModal`.
- `public/data/`: Synthetic baseline dataset (`audit-events.json`) and 4 import demonstration fixtures (`valid.csv`, `valid.json`, `mixed.csv`, `mixed.json`).
- `scripts/generate-data.mjs`: Seeded deterministic data generator (`Mulberry32`).
- `tests/`: Vitest unit suite (`tests/logic.test.ts`, 41 tests) and Playwright browser suite (`tests/e2e.spec.ts`, 5 specs).

### `AuditEvent` Data Structure
Each event in `audit-events.json` (and normalized imports) uses this shape:
- `id` (`string`): Unique event identifier (e.g., `EVT-2026-0001`).
- `timestamp` (`string`): ISO-8601 timestamp with timezone offset, preserved verbatim in exports and detail drawers.
- `user` (`string`): Display name of the user performing the action.
- `action` (`'Created' | 'Updated' | 'Approved' | 'Rejected' | 'Deleted'`): Workflow action type.
- `recordType` (`'Invoice' | 'Payment' | 'Expense' | 'Account' | 'Transaction' | 'Vendor' | 'Purchase Order'`): Financial entity type.
- `recordId` (`string`): Identifier of the affected record (`0`–`249` in baseline data).
- `summary` (`string`): Concise human-readable description of the change.
- `changes` (`FieldChange[]`): Array of `{ field, before?, after? }` before/after diffs.
- `source` (`'synthetic' | 'simulated-import'`): Provenance tag.
- `department` / `notes` (`string`, optional): Organizational context shown in expanded drawers and directory summaries.

---

## Using Import Center & Export Center

### Sample Import Fixtures (`public/data/`)
- `valid.csv` — 6 valid CSV rows (`User A`–`User D`)
- `valid.json` — 6 valid JSON records (`User A`–`User D`, mixing `camelCase` and `snake_case`)
- `mixed.csv` — 10 CSV rows (3 eligible including quoted commas, 1 duplicate, 2 conflicts, 4 invalid)
- `mixed.json` — 10 JSON records (3 eligible including `snake_case`, 1 duplicate, 2 conflicts, 4 invalid)

### Import Steps
1. Open **Import Center** from the sidebar (or mobile nav).
2. Drag and drop or browse a `.csv` or `.json` file.
3. Inspect the read-only **Preview** outcome counts and table (feed state is unchanged).
4. Click **Continue to Confirm**, check the simulated-import confirmation box, and click **Simulated Apply**.
5. Review the reconciled summary (**Imported**, **Skipped**, **Duplicate**, **Conflict**, **Invalid**) and inspect the imported entries in **Audit Trail** or **Users & Activity**.

### Export Steps
1. Optionally filter or select rows in **Audit Trail** / **Starred Events**, then open **Export Center** (or **Export Selected**).
2. Choose **CSV** or **JSON** and select allowlisted columns to include.
3. Optionally open **Preview Output** (first 5 rows) before clicking **Download CSV** or **Download JSON**.

---

## Project Limitations (By Design)

- No user authentication or role-based access control
- No backend server or persistent database (only starred event IDs persist in browser `localStorage`)
- No live banking, ERP, or external schema-mapping integrations
- Simulated imports and removals only modify in-memory React state for the current session and reset on reload
- Formal compliance with any external standalone PRD is outside the verified repository scope
