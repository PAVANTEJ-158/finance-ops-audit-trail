# Project G491: Audit Trail Visualisation for Finance Ops

A decoupled **TypeScript + React (Vite)** Finance Operations audit trail viewer, allowlisted CSV/JSON exporter, and bounded template import preview/dry-run workflow styled with a warm cream and forest-green SaaS interface.

## Clean-Checkout Setup

```bash
npm install
npm run dev
```

The Vite dev server runs on **http://localhost:5173** (`strictPort: true`) for local development and live preview.

### Available Scripts
- `npm run dev` — Start Vite dev server at `http://localhost:5173`
- `npm run typecheck` — Run `tsc --noEmit` across `src/`, `tests/`, and config files
- `npm run build` — Typecheck and create production bundle in `dist/`
- `npm run preview` — Preview production bundle locally on port `4173`
- `npm test` — Run Vitest unit and integration tests (`node` environment)
- `npm run test:watch` — Run Vitest in watch mode
- `npm run test:e2e` — Run Playwright end-to-end browser tests

## Folder Map

- `index.html` — HTML entry page loading `/src/main.tsx`
- `vercel.json` — Vercel Vite framework, build command (`npm run build`), and `dist` output directory config
- `.gitignore` — Excludes dependencies, build output, test artifacts, local backups, and environment files
- `src/main.tsx` — Mounts React `<App />` and imports `papermorphism.css`
- `src/App.tsx` — Top-level state for audit events, filters, timezone, pagination, and modals
- `src/styles/papermorphism.css` — Warm cream & forest-green SaaS theme, responsive filter grid, audit table, and centered modal styles
- `src/utils/download.ts` — Shared browser `Blob` download helper (`downloadTextFile`) used by Export and Import modals
- `src/fixtures/auditFixtures.ts` — Deterministic 1,000-event synthetic dataset and sample CSV/JSON templates
- `src/domain/contracts.ts` — Core TypeScript interfaces and explicit allowlists (`ALLOWED_ENTITY_TYPES`, `ALLOWED_AUDIT_ACTIONS`, `ALLOWED_EXPORT_FIELDS`)
- `src/domain/sourceAdapter.ts` — Replaceable `AuditSourceAdapter` boundary (`FixtureAuditSourceAdapter` default)
- `src/domain/normalizer.ts` — Normalizes `camelCase`/`snake_case` variants, formats enum labels, validates ISO-8601 timestamps, formats display timezones while keeping source timestamps, and drops sensitive `before`/`after`/`payload`/`amount` fields
- `src/domain/queryViewModel.ts` — Builds newest-first sorted index and `Map`/`Set` facet lookup indices for filtering
- `src/domain/exportBuilder.ts` — Allowlist-only column projection for versioned JSON and RFC 4180 CSV with spreadsheet formula neutralization (`'` prefix before `=`, `+`, `-`, `@`, `\t`, `\r`)
- `src/domain/templateImport.ts` — Parses UTF-8 CSV and versioned JSON envelopes (`schemaVersion: "1.0"`), runs read-only preview with duplicate/conflict detection, and guards the apply boundary with explicit user confirmation
- `src/domain/outcomeLogger.ts` — Reconciles per-row import outcomes and records OWASP-safe Activity Log entries with sensitive keys stripped
- `src/components/Modal.tsx` — Shared centered accessible modal wrapper (Escape close, backdrop click, focus trapping and restoration)
- `src/components/AuditFiltersBar.tsx` — Search, Type, User, Activity, date range, timezone, clear filters, and collapsible mobile filter controls
- `src/components/AuditTrailTable.tsx` — Paginated 7-column audit table with loading, error, empty states, and responsive pagination
- `src/components/ExportModal.tsx` — Centered allowlisted field selector, CSV/JSON preview, and download modal
- `src/components/ImportModal.tsx` — Centered drag-and-drop / file-picker upload, read-only preview, explicit confirmation, simulated apply, and Activity Log JSON download modal
- `docs/TEMPLATE_FORMAT.md` — Template schema v1.0 specification, validation rules, and verbatim examples
- `tests/` — Vitest unit/integration tests (`tests/unit/`, `tests/integration/`) and Playwright E2E suite (`tests/e2e/auditTrail.spec.ts`)

## Data Flow (5 Plain Steps)

1. **Load & Normalize:** `App.tsx` fetches 1,000 synthetic source records via `FixtureAuditSourceAdapter` and runs `normalizeSourceRecords()` to standardize fields, drop sensitive payloads, and keep both display and original source timestamps.
2. **Index & Filter:** `buildAuditIndex()` sorts events newest-first and builds facet `Map`/`Set` indices; `queryAuditEvents()` filters by Type (`entityType`), User (`actor`), Activity (`action`), UTC date bounds, and keyword.
3. **Display & Switch Timezone:** `AuditTrailTable` renders 50 filtered rows per page; switching the display timezone updates `displayTimestamp` in memory without re-fetching.
4. **Allowlisted Export:** `ExportModal` passes the current `filteredEvents` and user-chosen allowlisted fields to `buildAuditExport()`, producing versioned JSON or RFC 4180 CSV (with spreadsheet formula neutralization) for download.
5. **Upload -> Preview -> Confirm -> Apply Import:** `ImportModal` accepts drag-and-drop or file-picker UTF-8 CSV and Schema v1.0 JSON templates, validates read-only via `previewTemplateImport()` (flagging invalid rows, intra-file duplicates, and existing-record conflicts to skip), blocks writes until confirmed, then calls `applyTemplateImport()` against the adapter and records reconciled per-row outcomes.

## Test Commands

```bash
npm run typecheck
npm run build
npm test
npm run test:e2e
```

See [`docs/TEMPLATE_FORMAT.md`](docs/TEMPLATE_FORMAT.md) for JSON/CSV template specifications, validation rules, and examples.

## Known Limitations & Scope Boundaries

- **In-memory state only:** Loaded and imported audit events reside in React memory and reset on page refresh; there is no database or live Finance Ops write endpoint (dry-run apply is simulated by `FixtureAuditSourceAdapter`).
- **UTC date-filter boundaries:** `From` and `Through` date pickers filter against UTC day boundaries (`00:00:00.000Z` to `23:59:59.999Z`) regardless of the selected display timezone.
- **In-memory `OutcomeLogger`:** Sanitized diagnostic logs (`OutcomeLogger`) are retained in memory and verified in tests, rather than rendered in a separate UI log viewer.
- **Playwright `test-results` permissions:** On synced folders (such as OneDrive) or restricted sandboxes, Playwright may need write access to clear and recreate `test-results/`.
- **PRD scope exclusions:** Stretch features (daily/entity activity charts, saved filter presets, redacted export toggles) and authentication/authorization are intentionally excluded.
