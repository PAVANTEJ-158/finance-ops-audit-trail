import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import {
  ActivityFeed,
  AppSidebar,
  BulkActionBar,
  EditorialHeader,
  FilterBar,
  LoadingSkeleton,
  OverviewSummary,
  RowContextMenu,
  SessionToast,
  UsersActivityView,
} from './components';
import {
  DATASET_PERIOD,
  DEFAULT_FILTERS,
  applyImportSummary,
  buildDailyActivitySeries,
  filterEvents,
  getDynamicDateLabel,
  getSelectedEvents,
  getUniqueUsers,
  groupEventsByDate,
  hasActiveFilters,
  loadAuditDataset,
  loadStarredIds,
  pruneSelectedIds,
  removeEventsByIds,
  restoreRemovedEvents,
  saveStarredIds,
  sortEventsNewestFirst,
  toggleSelectAllVisible,
  toggleSelectedId,
  toggleStarredId,
} from './logic';
import { ExportCenterModal, ImportCenterModal, RemoveSelectedModal } from './modals';
import type {
  AuditDataset,
  AuditEvent,
  ExportScope,
  FilterState,
  ImportSummary,
  SidebarSection,
  WorkspaceView,
} from './types';

interface ContextMenuState {
  eventId: string;
  x: number;
  y: number;
}

interface SessionNoticeState {
  message: string;
  canUndo: boolean;
}

export function App() {
  const [dataset, setDataset] = useState<AuditDataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [sidebarPinned, setSidebarPinned] = useState(true);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [sidebarFocusWithin, setSidebarFocusWithin] = useState(false);
  const sidebarExpanded = sidebarPinned || sidebarHovered || sidebarFocusWithin;

  const [activeView, setActiveView] = useState<WorkspaceView>('overview');
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportScope, setExportScope] = useState<ExportScope>('filtered');
  const [removeModalOpen, setRemoveModalOpen] = useState(false);

  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [filtersPanelOpen, setFiltersPanelOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [starredIds, setStarredIds] = useState<Set<string>>(() => loadStarredIds());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [lastRemoval, setLastRemoval] = useState<AuditEvent[] | null>(null);
  const [sessionNotice, setSessionNotice] = useState<SessionNoticeState | null>(null);

  useEffect(() => {
    let active = true;

    loadAuditDataset()
      .then((loaded) => {
        if (active) {
          setDataset(loaded);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const message =
            err instanceof Error ? err.message : 'Unable to load audit dataset.';
          setError(message);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    saveStarredIds(starredIds);
  }, [starredIds]);

  useEffect(() => {
    if (!selectionMode || importModalOpen || exportModalOpen || removeModalOpen || contextMenu) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectionMode(false);
        setSelectedIds(new Set());
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectionMode, importModalOpen, exportModalOpen, removeModalOpen, contextMenu]);

  const activeSection: SidebarSection = importModalOpen
    ? 'import'
    : exportModalOpen
      ? 'export'
      : activeView;

  const existingIds = useMemo(
    () => new Set(dataset ? dataset.events.map((event) => event.id) : []),
    [dataset],
  );

  const activeStarredCount = useMemo(() => {
    if (!dataset) {
      return 0;
    }
    let count = 0;
    for (const event of dataset.events) {
      if (starredIds.has(event.id)) {
        count++;
      }
    }
    return count;
  }, [dataset, starredIds]);

  const users = useMemo(
    () => (dataset ? getUniqueUsers(dataset.events) : []),
    [dataset],
  );

  const dayCount = useMemo(() => {
    if (!dataset) {
      return 0;
    }
    return buildDailyActivitySeries(dataset.events, dataset.events, new Date()).length;
  }, [dataset]);

  const todayCount = useMemo(() => {
    if (!dataset) {
      return 0;
    }
    const now = new Date();
    return dataset.events.filter(
      (event) => getDynamicDateLabel(event.timestamp, now) === 'Today',
    ).length;
  }, [dataset]);

  const filteredEvents = useMemo(() => {
    if (!dataset) {
      return [];
    }
    return filterEvents(dataset.events, filters, starredIds);
  }, [dataset, filters, starredIds]);

  const starredViewFilters = useMemo<FilterState>(
    () => ({ ...filters, starredOnly: true }),
    [filters],
  );

  const starredViewEvents = useMemo(() => {
    if (!dataset) {
      return [];
    }
    return filterEvents(dataset.events, starredViewFilters, starredIds);
  }, [dataset, starredViewFilters, starredIds]);

  const activeFeedEvents =
    activeView === 'starred' ? starredViewEvents : filteredEvents;

  const sortedExportEvents = useMemo(
    () => sortEventsNewestFirst(activeFeedEvents),
    [activeFeedEvents],
  );

  const selectedEvents = useMemo(() => {
    if (!dataset) {
      return [];
    }
    return getSelectedEvents(dataset.events, selectedIds);
  }, [dataset, selectedIds]);

  const visibleSelectedCount = useMemo(() => {
    let count = 0;
    for (const event of activeFeedEvents) {
      if (selectedIds.has(event.id)) {
        count++;
      }
    }
    return count;
  }, [activeFeedEvents, selectedIds]);

  const allVisibleSelected =
    activeFeedEvents.length > 0 && visibleSelectedCount === activeFeedEvents.length;
  const someVisibleSelected =
    visibleSelectedCount > 0 && visibleSelectedCount < activeFeedEvents.length;

  const dateGroups = useMemo(
    () => groupEventsByDate(activeFeedEvents, new Date()),
    [activeFeedEvents],
  );

  const handleUpdateFilters = (patch: Partial<FilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const handleClearFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  const closeAllModals = () => {
    setImportModalOpen(false);
    setExportModalOpen(false);
    setRemoveModalOpen(false);
  };

  const handleNavigateView = (view: WorkspaceView) => {
    closeAllModals();
    setContextMenu(null);
    setActiveView(view);
  };

  const handleFilterAuditTrail = (patch: Partial<FilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    closeAllModals();
    setActiveView('audit-trail');
  };

  const handleToggleStar = (eventId: string) => {
    setStarredIds((prev) => toggleStarredId(prev, eventId));
  };

  const handleToggleSelect = (eventId: string) => {
    setSelectedIds((prev) => toggleSelectedId(prev, eventId));
  };

  const handleEnterSelectionMode = () => {
    setSelectionMode(true);
  };

  const handleExitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const handleLongPressSelect = (eventId: string) => {
    setSelectionMode(true);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.add(eventId);
      return next;
    });
  };

  const handleContextToggleSelect = (eventId: string) => {
    setSelectionMode(true);
    setSelectedIds((prev) => toggleSelectedId(prev, eventId));
  };

  const handleToggleSelectAllVisible = () => {
    setSelectedIds((prev) => toggleSelectAllVisible(prev, activeFeedEvents));
  };

  const handleToggleSelectGroup = (groupEvents: readonly AuditEvent[]) => {
    setSelectedIds((prev) => toggleSelectAllVisible(prev, groupEvents));
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleToggleExpand = (eventId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(eventId)) {
        next.delete(eventId);
      } else {
        next.add(eventId);
      }
      return next;
    });
  };

  const handleOpenContextMenu = (
    e: MouseEvent<HTMLElement>,
    eventId: string,
  ) => {
    e.preventDefault();
    setContextMenu({ eventId, x: e.clientX, y: e.clientY });
  };

  const handleApplyImport = (previewSummary: ImportSummary): ImportSummary => {
    if (!dataset) {
      return previewSummary;
    }
    const { nextEvents, appliedSummary } = applyImportSummary(
      dataset.events,
      previewSummary,
    );
    if (appliedSummary.imported > 0) {
      setDataset({
        ...dataset,
        totalEvents: nextEvents.length,
        events: nextEvents,
      });
    }
    return appliedSummary;
  };

  const handleConfirmRemoveSelected = () => {
    if (!dataset || selectedIds.size === 0) {
      setRemoveModalOpen(false);
      return;
    }
    const { nextEvents, removedEvents } = removeEventsByIds(
      dataset.events,
      selectedIds,
    );
    if (removedEvents.length === 0) {
      setRemoveModalOpen(false);
      return;
    }

    const validNextIds = new Set(nextEvents.map((event) => event.id));
    setDataset({
      ...dataset,
      totalEvents: nextEvents.length,
      events: nextEvents,
    });
    setSelectedIds(new Set());
    setSelectionMode(false);
    setExpandedIds((prev) => pruneSelectedIds(prev, validNextIds));
    setLastRemoval(removedEvents);
    setRemoveModalOpen(false);
    setSessionNotice({
      message: `Removed ${removedEvents.length} ${
        removedEvents.length === 1 ? 'record' : 'records'
      } from the local working session.`,
      canUndo: true,
    });
  };

  const handleUndoRemoval = () => {
    if (!dataset || !lastRemoval || lastRemoval.length === 0) {
      return;
    }
    const restoredEvents = restoreRemovedEvents(dataset.events, lastRemoval);
    setDataset({
      ...dataset,
      totalEvents: restoredEvents.length,
      events: restoredEvents,
    });
    const restoredCount = lastRemoval.length;
    setLastRemoval(null);
    setSessionNotice({
      message: `Restored ${restoredCount} ${
        restoredCount === 1 ? 'record' : 'records'
      } to the working session.`,
      canUndo: false,
    });
  };

  const handleToggleSidebarPin = () => {
    setSidebarPinned((prev) => !prev);
    setSidebarHovered(false);
    setSidebarFocusWithin(false);
  };

  const modalExportEvents =
    exportScope === 'selected' ? selectedEvents : sortedExportEvents;

  const isStarredScopedView = activeView === 'starred';
  const showBulkBar =
    (activeView === 'audit-trail' || activeView === 'starred') &&
    (selectionMode || selectedEvents.length > 0);

  return (
    <div className={`app-shell${sidebarPinned ? ' sidebar-pinned' : ' sidebar-unpinned'}`}>
      <AppSidebar
        activeSection={activeSection}
        pinned={sidebarPinned}
        expanded={sidebarExpanded}
        totalCount={dataset?.events.length ?? 0}
        exportCount={activeFeedEvents.length}
        starredCount={activeStarredCount}
        userCount={users.length}
        dayCount={dayCount}
        onSelectView={handleNavigateView}
        onOpenImportCenter={() => {
          closeAllModals();
          setImportModalOpen(true);
        }}
        onOpenExportCenter={() => {
          closeAllModals();
          setExportScope('filtered');
          setExportModalOpen(true);
        }}
        onHoverChange={setSidebarHovered}
        onFocusWithinChange={setSidebarFocusWithin}
        onTogglePin={handleToggleSidebarPin}
      />

      <div className="workspace-column">
        <EditorialHeader
          activeView={activeView}
          totalCount={dataset?.events.length ?? 0}
          filteredCount={filteredEvents.length}
          starredCount={activeStarredCount}
          userCount={users.length}
          selectedCount={selectedEvents.length}
          periodLabel={DATASET_PERIOD.label}
          hasFilters={hasActiveFilters(filters)}
          onOpenAuditTrail={() => handleNavigateView('audit-trail')}
        />

        <main className="main-container">
          {loading && <LoadingSkeleton />}

          {!loading && error && (
            <div className="status-banner error" role="alert">
              Error loading dataset: {error}
            </div>
          )}

          {!loading && !error && dataset && (
            <div className="workspace-stack">
              {sessionNotice && (
                <SessionToast
                  message={sessionNotice.message}
                  canUndo={sessionNotice.canUndo}
                  onUndo={handleUndoRemoval}
                  onDismiss={() => setSessionNotice(null)}
                />
              )}

              {activeView === 'overview' && (
                <OverviewSummary
                  dataset={dataset}
                  filteredEvents={filteredEvents}
                  todayCount={todayCount}
                  starredCount={activeStarredCount}
                  filters={filters}
                  onUpdateFilters={handleUpdateFilters}
                  onClearFilters={handleClearFilters}
                  onOpenAuditTrail={() => handleNavigateView('audit-trail')}
                  onFilterAuditTrail={handleFilterAuditTrail}
                  onOpenUsers={() => handleNavigateView('users')}
                />
              )}

              {(activeView === 'audit-trail' || activeView === 'starred') && (
                <>
                  <FilterBar
                    filters={filters}
                    filtersOpen={filtersPanelOpen}
                    users={users}
                    totalCount={
                      isStarredScopedView
                        ? activeStarredCount
                        : dataset.events.length
                    }
                    filteredCount={activeFeedEvents.length}
                    selectionMode={selectionMode}
                    hideStarredToggle={isStarredScopedView}
                    onToggleFiltersOpen={() =>
                      setFiltersPanelOpen((prev) => !prev)
                    }
                    onEnterSelectionMode={handleEnterSelectionMode}
                    onExitSelectionMode={handleExitSelectionMode}
                    onUpdateFilters={handleUpdateFilters}
                    onClearFilters={handleClearFilters}
                  />

                  {showBulkBar && (
                    <BulkActionBar
                      selectedCount={selectedEvents.length}
                      visibleSelectedCount={visibleSelectedCount}
                      filteredCount={activeFeedEvents.length}
                      allVisibleSelected={allVisibleSelected}
                      someVisibleSelected={someVisibleSelected}
                      onToggleSelectAllVisible={handleToggleSelectAllVisible}
                      onExportSelected={() => {
                        closeAllModals();
                        setExportScope('selected');
                        setExportModalOpen(true);
                      }}
                      onRemoveSelected={() => {
                        closeAllModals();
                        setRemoveModalOpen(true);
                      }}
                      onClearSelection={handleClearSelection}
                      onExitSelection={handleExitSelectionMode}
                    />
                  )}

                  <ActivityFeed
                    groups={dateGroups}
                    selectionMode={selectionMode}
                    selectedIds={selectedIds}
                    starredIds={starredIds}
                    expandedIds={expandedIds}
                    hasFilters={hasActiveFilters(filters)}
                    emptyMode={isStarredScopedView ? 'starred' : 'default'}
                    onToggleSelect={handleToggleSelect}
                    onToggleSelectGroup={handleToggleSelectGroup}
                    onLongPressSelect={handleLongPressSelect}
                    onToggleStar={handleToggleStar}
                    onToggleExpand={handleToggleExpand}
                    onClearFilters={handleClearFilters}
                    onOpenAuditTrail={() => handleNavigateView('audit-trail')}
                    onOpenContextMenu={handleOpenContextMenu}
                  />
                </>
              )}

              {activeView === 'users' && (
                <UsersActivityView
                  events={dataset.events}
                  activeUserFilter={filters.user}
                  onFilterUserInAuditTrail={(userName) =>
                    handleFilterAuditTrail({ user: userName })
                  }
                  onOpenAuditTrail={() => handleNavigateView('audit-trail')}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {contextMenu && (
        <RowContextMenu
          eventId={contextMenu.eventId}
          x={contextMenu.x}
          y={contextMenu.y}
          isSelected={selectedIds.has(contextMenu.eventId)}
          isStarred={starredIds.has(contextMenu.eventId)}
          isExpanded={expandedIds.has(contextMenu.eventId)}
          onToggleSelect={handleContextToggleSelect}
          onToggleStar={handleToggleStar}
          onToggleExpand={handleToggleExpand}
          onClose={() => setContextMenu(null)}
        />
      )}

      <ImportCenterModal
        isOpen={importModalOpen}
        existingIds={existingIds}
        onClose={() => setImportModalOpen(false)}
        onApplyImport={handleApplyImport}
      />

      <ExportCenterModal
        isOpen={exportModalOpen}
        events={modalExportEvents}
        totalCount={dataset?.events.length ?? 0}
        scope={exportScope}
        onClose={() => setExportModalOpen(false)}
      />

      <RemoveSelectedModal
        isOpen={removeModalOpen}
        selectedEvents={selectedEvents}
        onClose={() => setRemoveModalOpen(false)}
        onConfirmRemove={handleConfirmRemoveSelected}
      />
    </div>
  );
}
