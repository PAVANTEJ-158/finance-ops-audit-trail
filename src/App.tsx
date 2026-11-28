import React, { useEffect, useMemo, useState } from 'react';
import { AuditFiltersBar } from './components/AuditFiltersBar.tsx';
import { AuditTrailTable } from './components/AuditTrailTable.tsx';
import { ExportModal } from './components/ExportModal.tsx';
import { ImportModal } from './components/ImportModal.tsx';
import type { AuditEvent, AuditFilterCriteria } from './domain/contracts.ts';
import {
  normalizeSourceRecords,
  reformatEventsForTimezone,
} from './domain/normalizer.ts';
import { OutcomeLogger } from './domain/outcomeLogger.ts';
import {
  buildAuditIndex,
  getFacetOptions,
  queryAuditEvents,
} from './domain/queryViewModel.ts';
import { FixtureAuditSourceAdapter } from './domain/sourceAdapter.ts';

const PAGE_SIZE = 50;

const EMPTY_FILTERS: AuditFilterCriteria = {
  entityType: 'ALL',
  actor: 'ALL',
  action: 'ALL',
  dateFrom: '',
  dateTo: '',
  keyword: '',
};

const auditSource = new FixtureAuditSourceAdapter({ recordCount: 1000 });
const activityLog = new OutcomeLogger();

export const App: React.FC = () => {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [displayTimezone, setDisplayTimezone] = useState<string>('UTC');
  const [criteria, setCriteria] = useState<AuditFilterCriteria>(EMPTY_FILTERS);
  const [page, setPage] = useState<number>(1);
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [importOpen, setImportOpen] = useState<boolean>(false);

  async function loadAuditData() {
    setLoading(true);
    setLoadError(null);
    try {
      const rawRecords = await auditSource.fetchAuditRecords();
      const { events: normalized, diagnostics } = normalizeSourceRecords(
        rawRecords,
        displayTimezone
      );
      setEvents(normalized);
      activityLog.record('INFO', 'SOURCE', 'Loaded synthetic audit fixture', {
        adapter: auditSource.adapterName,
        loadedCount: normalized.length,
        diagnosticCount: diagnostics.length,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to load audit records.';
      setLoadError(msg);
      activityLog.record('ERROR', 'SOURCE', 'Failed to load audit source');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAuditData();
    // Initial load only; timezone switching reformats existing events in memory
  }, []);

  const handleTimezoneChange = (nextTz: string) => {
    setDisplayTimezone(nextTz);
    setEvents((prev) => reformatEventsForTimezone(prev, nextTz));
  };

  const handleCriteriaChange = (next: AuditFilterCriteria) => {
    setCriteria(next);
    setPage(1);
  };

  const handleResetFilters = () => {
    setCriteria(EMPTY_FILTERS);
    setPage(1);
  };

  const auditIndex = useMemo(() => buildAuditIndex(events), [events]);
  const facetOptions = useMemo(() => getFacetOptions(auditIndex), [auditIndex]);
  const filteredEvents = useMemo(
    () => queryAuditEvents(auditIndex, criteria),
    [auditIndex, criteria]
  );

  const handleEventsImported = (newEvents: AuditEvent[]) => {
    setEvents((prev) => {
      const seen = new Set(prev.map((ev) => ev.eventId));
      const unique = newEvents.filter((ev) => !seen.has(ev.eventId));
      if (unique.length === 0) return prev;
      const reformatted = reformatEventsForTimezone(unique, displayTimezone);
      return [...reformatted, ...prev];
    });
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1 className="app-title">Audit Trail</h1>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setImportOpen(true)}
            disabled={loading || !!loadError}
            data-testid="open-import-btn"
          >
            Import
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setExportOpen(true)}
            disabled={loading || !!loadError}
            data-testid="open-export-btn"
          >
            Export ({filteredEvents.length})
          </button>
        </div>
      </header>

      <AuditFiltersBar
        criteria={criteria}
        onChange={handleCriteriaChange}
        onReset={handleResetFilters}
        entityTypes={facetOptions.entityTypes}
        actors={facetOptions.actors}
        actions={facetOptions.actions}
        displayTimezone={displayTimezone}
        onTimezoneChange={handleTimezoneChange}
      />

      <div className="status-strip" data-testid="ledger-status-strip">
        <span>
          Showing{' '}
          <strong className="mono" data-testid="matching-count">
            {filteredEvents.length}
          </strong>{' '}
          of <span className="mono">{auditIndex.events.length}</span> records
        </span>
        <span className="mono">TZ: {displayTimezone}</span>
      </div>

      <AuditTrailTable
        events={filteredEvents}
        loading={loading}
        error={loadError}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        onRetry={() => void loadAuditData()}
      />

      <footer className="app-footer">
        Client-side prototype using synthetic audit records and simulated import
        operations.
      </footer>

      <ExportModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        filteredEvents={filteredEvents}
        logger={activityLog}
      />

      <ImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        existingEventIds={auditIndex.eventIdSet}
        displayTimezone={displayTimezone}
        adapter={auditSource}
        logger={activityLog}
        onEventsImported={handleEventsImported}
      />
    </div>
  );
};

export default App;
