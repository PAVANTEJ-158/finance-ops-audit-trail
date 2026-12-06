import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import {
  AUDIT_ACTIONS,
  DATASET_PERIOD,
  RECORD_TYPES,
  RECORD_TYPE_DESCRIPTIONS,
  buildActionDistribution,
  buildChronologicalInsight,
  buildDailyActivitySeries,
  buildRecordTypeDistribution,
  buildUserActivityDistribution,
  buildUserDirectorySummaries,
  countByField,
  countPanelFilters,
  formatEventClock,
  formatSummaryArrow,
  getActiveFilterChips,
  getDynamicDateLabel,
  getLocalTimezoneLabel,
  getUserInitials,
  getUserProfile,
} from './logic';
import type {
  AuditAction,
  AuditDataset,
  AuditEvent,
  DateGroup,
  FilterState,
  RecordType,
  SidebarSection,
  WorkspaceView,
} from './types';

function AnimatedNumber({ value }: { value: number }) {
  const [displayValue, setDisplayValue] = useState(value);
  const previousRef = useRef(value);

  useEffect(() => {
    const start = previousRef.current;
    if (start === value) {
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (
      reducedMotion ||
      typeof window === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function'
    ) {
      previousRef.current = value;
      setDisplayValue(value);
      return;
    }

    const duration = 220;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(start + (value - start) * eased));
      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        previousRef.current = value;
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
      previousRef.current = value;
    };
  }, [value]);

  return <>{displayValue}</>;
}

export function LoadingSkeleton() {
  return (
    <div
      className="workspace-stack skeleton-stack"
      aria-busy="true"
      aria-label="Loading audit workspace"
    >
      <div className="skeleton-hero">
        <div className="skeleton-line skeleton-eyebrow" />
        <div className="skeleton-line skeleton-heading" />
      </div>
      <div className="skeleton-overview-grid">
        <div className="skeleton-block skeleton-tall" />
        <div className="skeleton-block skeleton-tall" />
      </div>
      <div className="skeleton-filter" />
      <div className="skeleton-ledger">
        <div className="skeleton-line skeleton-row" />
        <div className="skeleton-line skeleton-row" />
        <div className="skeleton-line skeleton-row" />
        <div className="skeleton-line skeleton-row" />
      </div>
    </div>
  );
}

function SearchIcon() {
  return (
    <svg
      className="search-input-icon"
      viewBox="0 0 20 20"
      width="16"
      height="16"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M13.25 13.25L16.5 16.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

function FilterChipsList({
  chips,
  onUpdateFilters,
}: {
  chips: ReturnType<typeof getActiveFilterChips>;
  onUpdateFilters: (patch: Partial<FilterState>) => void;
}) {
  return (
    <div className="filter-chips-list">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          className="filter-chip-btn"
          aria-label={`Remove ${chip.label}: ${chip.value} filter`}
          onClick={() => onUpdateFilters(chip.clearPatch)}
        >
          <span className="filter-chip-key">{chip.label}:</span>{' '}
          <span>{chip.value}</span>
          <span aria-hidden="true">&times;</span>
        </button>
      ))}
    </div>
  );
}

interface AppSidebarProps {
  activeSection: SidebarSection;
  pinned: boolean;
  expanded: boolean;
  totalCount: number;
  exportCount: number;
  starredCount: number;
  userCount: number;
  dayCount: number;
  onSelectView: (view: WorkspaceView) => void;
  onOpenImportCenter: () => void;
  onOpenExportCenter: () => void;
  onHoverChange: (hovered: boolean) => void;
  onFocusWithinChange: (focused: boolean) => void;
  onTogglePin: () => void;
}

function isDesktopHoverDevice(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.innerWidth > 900 &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches
  );
}

export function AppSidebar({
  activeSection,
  pinned,
  expanded,
  totalCount,
  exportCount,
  starredCount,
  userCount,
  dayCount,
  onSelectView,
  onOpenImportCenter,
  onOpenExportCenter,
  onHoverChange,
  onFocusWithinChange,
  onTogglePin,
}: AppSidebarProps) {
  const isFiltered = exportCount !== totalCount;
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const focusWithinRef = useRef(false);
  const suppressHoverUntilLeaveRef = useRef(false);
  const suppressFocusUntilBlurRef = useRef(false);

  const clearTimers = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, []);

  const scheduleHoverOpen = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (
      pinned ||
      suppressHoverUntilLeaveRef.current ||
      openTimerRef.current !== null ||
      !isDesktopHoverDevice()
    ) {
      return;
    }
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      onHoverChange(true);
    }, 90);
  };

  const handleMouseEnter = () => {
    if (focusWithinRef.current) {
      return;
    }
    scheduleHoverOpen();
  };

  const handleMouseMove = () => {
    if (pinned || suppressHoverUntilLeaveRef.current || !isDesktopHoverDevice()) {
      return;
    }
    if (!expanded) {
      scheduleHoverOpen();
    } else if (focusWithinRef.current) {
      onHoverChange(true);
    }
  };

  const handleMouseLeave = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    suppressHoverUntilLeaveRef.current = false;
    if (pinned) {
      return;
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onHoverChange(false);
    }, 110);
  };

  const handleFocus = () => {
    if (
      !pinned &&
      !suppressFocusUntilBlurRef.current &&
      typeof window !== 'undefined' &&
      window.innerWidth > 900
    ) {
      focusWithinRef.current = true;
      onFocusWithinChange(true);
    }
  };

  const handleBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      focusWithinRef.current = false;
      suppressFocusUntilBlurRef.current = false;
      onFocusWithinChange(false);
    }
  };

  const handlePinButtonClick = () => {
    clearTimers();
    focusWithinRef.current = false;
    if (pinned) {
      suppressHoverUntilLeaveRef.current = true;
      suppressFocusUntilBlurRef.current = true;
    } else {
      suppressHoverUntilLeaveRef.current = false;
      suppressFocusUntilBlurRef.current = false;
    }
    onTogglePin();
  };

  return (
    <aside
      className={`app-sidebar${expanded ? ' is-expanded' : ' is-collapsed'}${
        !pinned && expanded ? ' is-hover-overlay' : ''
      }`}
      data-pinned={pinned ? 'true' : 'false'}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      aria-label="Workspace sidebar"
    >
      <div className="sidebar-top">
        <div className="sidebar-brand">
          <div className="sidebar-brand-text">
            <span className="sidebar-brand-title">FinOps Audit</span>
            <span className="sidebar-brand-subtitle">Operations Workspace</span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Primary navigation">
          <div className="sidebar-nav-group">
            <button
              type="button"
              className={`sidebar-nav-btn${activeSection === 'overview' ? ' active' : ''}`}
              aria-current={activeSection === 'overview' ? 'page' : undefined}
              title="Overview"
              onClick={() => onSelectView('overview')}
            >
              <span className="sidebar-icon-slot" aria-hidden="true">
                <svg
                  className="sidebar-nav-icon"
                  viewBox="0 0 20 20"
                  width="18"
                  height="18"
                  fill="none"
                >
                  <rect
                    x="3.5"
                    y="3.5"
                    width="5.5"
                    height="5.5"
                    rx="1.25"
                    stroke="currentColor"
                    strokeWidth="1.65"
                  />
                  <rect
                    x="11"
                    y="3.5"
                    width="5.5"
                    height="5.5"
                    rx="1.25"
                    stroke="currentColor"
                    strokeWidth="1.65"
                  />
                  <rect
                    x="3.5"
                    y="11"
                    width="5.5"
                    height="5.5"
                    rx="1.25"
                    stroke="currentColor"
                    strokeWidth="1.65"
                  />
                  <rect
                    x="11"
                    y="11"
                    width="5.5"
                    height="5.5"
                    rx="1.25"
                    stroke="currentColor"
                    strokeWidth="1.65"
                  />
                </svg>
              </span>
              <span className="sidebar-nav-label">Overview</span>
            </button>

            <button
              type="button"
              className={`sidebar-nav-btn${activeSection === 'audit-trail' ? ' active' : ''}`}
              aria-current={activeSection === 'audit-trail' ? 'page' : undefined}
              title="Audit Trail"
              onClick={() => onSelectView('audit-trail')}
            >
              <span className="sidebar-icon-slot" aria-hidden="true">
                <svg
                  className="sidebar-nav-icon"
                  viewBox="0 0 20 20"
                  width="18"
                  height="18"
                  fill="none"
                >
                  <path
                    d="M4 5.5h12M4 10h12M4 14.5h8.5"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <span className="sidebar-nav-label">Audit Trail</span>
            </button>

            <button
              type="button"
              className={`sidebar-nav-btn${activeSection === 'starred' ? ' active' : ''}`}
              aria-current={activeSection === 'starred' ? 'page' : undefined}
              title="Starred Events"
              onClick={() => onSelectView('starred')}
            >
              <span className="sidebar-icon-slot" aria-hidden="true">
                <svg
                  className="sidebar-nav-icon"
                  viewBox="0 0 20 20"
                  width="18"
                  height="18"
                  fill="none"
                >
                  <path
                    d="M10 3.25l2.06 4.18 4.61.67-3.34 3.25.79 4.59L10 13.77l-4.12 2.17.79-4.59-3.34-3.25 4.61-.67L10 3.25z"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className="sidebar-nav-label">Starred Events</span>
              {starredCount > 0 && (
                <span className="sidebar-nav-badge" aria-hidden="true">
                  {starredCount}
                </span>
              )}
            </button>

            <button
              type="button"
              className={`sidebar-nav-btn${activeSection === 'users' ? ' active' : ''}`}
              aria-current={activeSection === 'users' ? 'page' : undefined}
              title="Users & Activity"
              onClick={() => onSelectView('users')}
            >
              <span className="sidebar-icon-slot" aria-hidden="true">
                <svg
                  className="sidebar-nav-icon"
                  viewBox="0 0 20 20"
                  width="18"
                  height="18"
                  fill="none"
                >
                  <circle cx="8" cy="7" r="2.75" stroke="currentColor" strokeWidth="1.65" />
                  <path
                    d="M3.5 15.75a4.5 4.5 0 0 1 9 0"
                    stroke="currentColor"
                    strokeWidth="1.65"
                    strokeLinecap="round"
                  />
                  <path
                    d="M13.25 5.25a2.25 2.25 0 0 1 0 4.5M14.5 12.25a3.5 3.5 0 0 1 2.75 3.5"
                    stroke="currentColor"
                    strokeWidth="1.65"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <span className="sidebar-nav-label">Users &amp; Activity</span>
              {userCount > 0 && (
                <span className="sidebar-nav-badge" aria-hidden="true">
                  {userCount}
                </span>
              )}
            </button>
          </div>

          <div className="sidebar-nav-group sidebar-nav-tools">
            <button
              type="button"
              className={`sidebar-nav-btn${activeSection === 'import' ? ' active' : ''}`}
              aria-haspopup="dialog"
              title="Import Center"
              onClick={onOpenImportCenter}
            >
              <span className="sidebar-icon-slot" aria-hidden="true">
                <svg
                  className="sidebar-nav-icon"
                  viewBox="0 0 20 20"
                  width="18"
                  height="18"
                  fill="none"
                >
                  <path
                    d="M10 3.5v8.5m0 0l-3.25-3.25M10 12l3.25-3.25M4 14.5v1.25A1.25 1.25 0 0 0 5.25 17h9.5A1.25 1.25 0 0 0 16 15.75V14.5"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className="sidebar-nav-label">Import Center</span>
            </button>

            <button
              type="button"
              className={`sidebar-nav-btn${activeSection === 'export' ? ' active' : ''}`}
              aria-haspopup="dialog"
              title="Export Center"
              onClick={onOpenExportCenter}
            >
              <span className="sidebar-icon-slot" aria-hidden="true">
                <svg
                  className="sidebar-nav-icon"
                  viewBox="0 0 20 20"
                  width="18"
                  height="18"
                  fill="none"
                >
                  <path
                    d="M10 12.5V4m0 0L6.75 7.25M10 4l3.25 3.25M4 14.5v1.25A1.25 1.25 0 0 0 5.25 17h9.5A1.25 1.25 0 0 0 16 15.75V14.5"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className="sidebar-nav-label">Export Center</span>
              {isFiltered && (
                <span className="sidebar-nav-badge" aria-hidden="true">
                  {exportCount}
                </span>
              )}
            </button>
          </div>
        </nav>
      </div>

      <div className="sidebar-bottom">
        <div className="sidebar-footer-stats" aria-label="Workspace summary">
          <div className="sidebar-footer-card">
            <div className="sidebar-footer-row">
              <span className="sidebar-footer-label">Total Events</span>
              <span className="sidebar-footer-value">{totalCount}</span>
            </div>
            <div className="sidebar-footer-row">
              <span className="sidebar-footer-label">Starred</span>
              <span className="sidebar-footer-value">{starredCount}</span>
            </div>
            <div className="sidebar-footer-row">
              <span className="sidebar-footer-label">Users</span>
              <span className="sidebar-footer-value">{userCount}</span>
            </div>
            <div className="sidebar-footer-row">
              <span className="sidebar-footer-label">Window Days</span>
              <span className="sidebar-footer-value">{dayCount}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="sidebar-pin-btn"
          aria-expanded={expanded}
          aria-pressed={pinned}
          aria-label={pinned ? 'Collapse sidebar' : 'Pin sidebar'}
          title={pinned ? 'Collapse sidebar (unpin)' : 'Pin sidebar open'}
          onClick={handlePinButtonClick}
        >
          <span className="sidebar-icon-slot" aria-hidden="true">
            <svg
              className="sidebar-pin-icon"
              viewBox="0 0 20 20"
              width="18"
              height="18"
              fill="none"
            >
              <path
                d="M12.5 4.5L7 10l5.5 5.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="sidebar-nav-label">
            {pinned ? 'Collapse sidebar' : 'Pin sidebar'}
          </span>
        </button>
      </div>
    </aside>
  );
}

interface EditorialHeaderProps {
  activeView: WorkspaceView;
  totalCount: number;
  filteredCount: number;
  starredCount: number;
  userCount: number;
  selectedCount: number;
  periodLabel: string;
  hasFilters: boolean;
  onOpenAuditTrail: () => void;
}

const VIEW_HEADER_META: Record<
  WorkspaceView,
  { eyebrowPrefix: string; title: string; subtitle: string }
> = {
  overview: {
    eyebrowPrefix: 'Finance Operations',
    title: 'Audit Overview',
    subtitle:
      'A chronological view of changes, approvals and activity across finance operations.',
  },
  'audit-trail': {
    eyebrowPrefix: 'Chronological Ledger',
    title: 'Audit Trail',
    subtitle:
      'Every recorded finance operations change in order. Select a record to inspect its before and after values.',
  },
  starred: {
    eyebrowPrefix: 'Review Queue',
    title: 'Starred Events',
    subtitle:
      'Audit records you bookmarked for follow-up, reconciliation, or controller review.',
  },
  users: {
    eyebrowPrefix: 'Team Directory',
    title: 'Users & Activity',
    subtitle:
      'Breakdown of audit events by user and role. Filter directly into the Audit Trail for any user.',
  },
};

export function EditorialHeader({
  activeView,
  totalCount,
  filteredCount,
  starredCount,
  userCount,
  selectedCount,
  periodLabel,
  hasFilters,
  onOpenAuditTrail,
}: EditorialHeaderProps) {
  const meta = VIEW_HEADER_META[activeView];

  return (
    <header className="editorial-header">
      <div className="editorial-header-left">
        <span className="editorial-eyebrow">
          {meta.eyebrowPrefix} &middot; {periodLabel}
        </span>
        <h1 className="editorial-page-title">{meta.title}</h1>
        <p className="editorial-page-subtitle">{meta.subtitle}</p>
      </div>

      <div className="editorial-header-actions">
        {selectedCount > 0 && (
          <span className="header-selected-pill">{selectedCount} selected</span>
        )}
        <span className="header-status-pill">
          {activeView === 'starred'
            ? `${starredCount} starred`
            : activeView === 'users'
              ? `${userCount} active users`
              : hasFilters
                ? `Showing ${filteredCount} of ${totalCount}`
                : `${totalCount} events`}
        </span>
        {activeView === 'overview' && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={onOpenAuditTrail}
          >
            Open Audit Trail
          </button>
        )}
      </div>
    </header>
  );
}

interface OverviewSummaryProps {
  dataset: AuditDataset;
  filteredEvents: readonly AuditEvent[];
  todayCount: number;
  starredCount: number;
  filters: FilterState;
  onUpdateFilters: (patch: Partial<FilterState>) => void;
  onClearFilters: () => void;
  onOpenAuditTrail: () => void;
  onFilterAuditTrail: (patch: Partial<FilterState>) => void;
  onOpenUsers: () => void;
}

const BENTO_ACTION_ORDER: readonly AuditAction[] = [
  'Approved',
  'Updated',
  'Rejected',
  'Created',
  'Deleted',
];

export function OverviewSummary({
  dataset,
  filteredEvents,
  todayCount,
  starredCount,
  filters,
  onUpdateFilters,
  onClearFilters,
  onOpenAuditTrail,
  onFilterAuditTrail,
  onOpenUsers,
}: OverviewSummaryProps) {
  const byAction = useMemo(
    () => countByField(dataset.events, (event) => event.action),
    [dataset.events],
  );
  const dailySeries = useMemo(
    () => buildDailyActivitySeries(dataset.events, filteredEvents, new Date()),
    [dataset.events, filteredEvents],
  );
  const actionDistribution = useMemo(
    () => buildActionDistribution(filteredEvents),
    [filteredEvents],
  );
  const userActivity = useMemo(
    () => buildUserActivityDistribution(dataset.events),
    [dataset.events],
  );
  const filteredByUser = useMemo(
    () => countByField(filteredEvents, (event) => event.user),
    [filteredEvents],
  );
  const recordTypeDist = useMemo(
    () => buildRecordTypeDistribution(dataset.events),
    [dataset.events],
  );
  const filteredByRecordType = useMemo(
    () => countByField(filteredEvents, (event) => event.recordType),
    [filteredEvents],
  );
  const insight = useMemo(
    () => buildChronologicalInsight(filteredEvents, new Date()),
    [filteredEvents],
  );

  const totalByAction = useMemo(
    () => buildChronologicalInsight(dataset.events, new Date()),
    [dataset.events],
  );

  const maxDailyTotal = useMemo(
    () => Math.max(1, ...dailySeries.map((point) => point.totalCount)),
    [dailySeries],
  );
  const yMax = Math.max(10, Math.ceil(maxDailyTotal / 10) * 10);
  const yMid = Math.round(yMax / 2);
  const avgPct = Math.min(96, Math.max(4, Math.round((insight.averagePerDay / yMax) * 100)));

  const maxUserCount = useMemo(
    () => Math.max(1, ...userActivity.map((item) => item.count)),
    [userActivity],
  );
  const maxRecordTypeCount = useMemo(
    () => Math.max(1, ...recordTypeDist.map((item) => item.count)),
    [recordTypeDist],
  );

  const activeChips = useMemo(
    () => getActiveFilterChips(filters, { includeStarred: true }),
    [filters],
  );

  const isFiltered = filteredEvents.length !== dataset.events.length || activeChips.length > 0;
  const activeSingleDay =
    filters.dateFrom && filters.dateFrom === filters.dateTo ? filters.dateFrom : '';
  const allEventsActive = !filters.action && !filters.starredOnly;

  const toggleActionFilter = (action: AuditAction) => {
    onUpdateFilters({
      starredOnly: false,
      action: filters.action === action ? '' : action,
    });
  };

  const resetActionFilters = () => {
    onUpdateFilters({ action: '', starredOnly: false });
  };

  const pctOfTotal = (count: number) =>
    dataset.events.length === 0
      ? '0%'
      : `${Math.round((count / dataset.events.length) * 100)}%`;

  return (
    <section
      id="audit-overview-section"
      className="overview-panel"
      aria-label="Audit overview summary"
    >
      {activeChips.length > 0 && (
        <div className="overview-active-bar" role="region" aria-label="Active overview filters">
          <div className="overview-active-left">
            <span className="overview-active-label">
              Filtered view: <strong>{filteredEvents.length}</strong> of {dataset.events.length} events
            </span>
            <FilterChipsList chips={activeChips} onUpdateFilters={onUpdateFilters} />
          </div>
          <div className="overview-active-actions">
            <button type="button" className="btn btn-secondary" onClick={onOpenAuditTrail}>
              Inspect in Audit Trail
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClearFilters}>
              Clear All
            </button>
          </div>
        </div>
      )}

      <div className="bento-overview-grid">
        {/* B. Main KPI Section */}
        <div className="overview-kpi-grid" role="region" aria-label="Key audit metrics">
          <div className="bento-card hero-anchor-card kpi-card-featured">
            <div className="hero-anchor-head">
              <div className="kpi-title-row">
                <span className="hero-anchor-label">Total Audit Events</span>
                <span className="hero-period-chip">{DATASET_PERIOD.label}</span>
              </div>
              <span className="metric-value hero-metric-value">
                <AnimatedNumber value={dataset.events.length} />
              </span>
              <p className="kpi-explain hero-explain">
                All recorded finance operations actions in this reporting period.
              </p>
              <p className="hero-anchor-subline">
                <span className="hero-live-dot" aria-hidden="true" />
                <span>{todayCount} events today</span>
                {isFiltered && (
                  <>
                    <span>&middot;</span>
                    <span>{filteredEvents.length} matching view</span>
                  </>
                )}
              </p>
            </div>

            {insight.latestEvent ? (
              <div className="overview-insight-bar">
                <span className="insight-text">
                  <strong>Latest Event:</strong>{' '}
                  <span className="mono">{insight.latestEvent.id}</span> &middot;{' '}
                  {insight.latestEvent.user} {insight.latestEvent.action.toLowerCase()}{' '}
                  {insight.latestEvent.recordType}{' '}
                  <span className="mono">{insight.latestEvent.recordId}</span> &middot;{' '}
                  <span className="mono">{formatEventClock(insight.latestEvent.timestamp)}</span>
                </span>
              </div>
            ) : (
              <div className="overview-insight-bar">
                <span className="insight-text">
                  <strong>Latest Event:</strong> No matching events in current filter view.
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            className={`bento-card kpi-card-btn${filters.action === 'Approved' ? ' is-active' : ''}`}
            aria-pressed={filters.action === 'Approved'}
            title="Records formally approved and cleared for processing. Click to filter by Approvals."
            onClick={() => toggleActionFilter('Approved')}
          >
            <div className="kpi-title-row">
              <span className="kpi-label">Approvals</span>
              <span className="mono kpi-share">{pctOfTotal(totalByAction.approvals)}</span>
            </div>
            <span className="metric-value kpi-number">
              <AnimatedNumber value={totalByAction.approvals} />
            </span>
            <span className="kpi-explain">
              Records formally approved and cleared for processing.
            </span>
          </button>

          <button
            type="button"
            className={`bento-card kpi-card-btn${filters.action === 'Updated' ? ' is-active' : ''}`}
            aria-pressed={filters.action === 'Updated'}
            title="Changes to statuses, schedules, terms, or cost centers. Click to filter by Updates."
            onClick={() => toggleActionFilter('Updated')}
          >
            <div className="kpi-title-row">
              <span className="kpi-label">Updates</span>
              <span className="mono kpi-share">{pctOfTotal(totalByAction.updates)}</span>
            </div>
            <span className="metric-value kpi-number">
              <AnimatedNumber value={totalByAction.updates} />
            </span>
            <span className="kpi-explain">
              Changes to statuses, schedules, terms, or cost centers.
            </span>
          </button>

          <button
            type="button"
            className={`bento-card kpi-card-btn${filters.action === 'Rejected' ? ' is-active' : ''}`}
            aria-pressed={filters.action === 'Rejected'}
            title="Items declined or returned during financial review. Click to filter by Rejections."
            onClick={() => toggleActionFilter('Rejected')}
          >
            <div className="kpi-title-row">
              <span className="kpi-label">Rejections</span>
              <span className="mono kpi-share">{pctOfTotal(totalByAction.rejections)}</span>
            </div>
            <span className="metric-value kpi-number">
              <AnimatedNumber value={totalByAction.rejections} />
            </span>
            <span className="kpi-explain">
              Items declined or returned during financial review.
            </span>
          </button>
        </div>

        {/* C & D: Action Breakdown + Daily Activity Trend */}
        <div className="bento-mid-row">
          <div className="bento-card action-bento-card">
            <div className="bento-card-header">
              <div className="bento-title-stack">
                <h2 className="bento-card-title">Action Breakdown</h2>
                <p className="bento-card-explain">
                  All Events shows the total log; choose any category below to filter.
                </p>
              </div>
              <span className="mono bento-card-meta">
                {isFiltered
                  ? `${filteredEvents.length} shown`
                  : `${dataset.events.length} total`}
              </span>
            </div>

            <div
              className="distribution-bar"
              role="img"
              aria-label="Action distribution across visible events"
            >
              {actionDistribution.map((item) => (
                <span
                  key={item.action}
                  className="distribution-segment"
                  data-action={item.action}
                  style={{
                    width: `${item.percentage}%`,
                    minWidth: item.count > 0 ? '4px' : '0',
                  }}
                  title={`${item.action}: ${item.count} (${item.percentage}%)`}
                />
              ))}
            </div>

            <button
              type="button"
              className={`action-tile-all${allEventsActive ? ' is-active' : ''}`}
              aria-pressed={allEventsActive}
              onClick={resetActionFilters}
            >
              <span className="action-tile-all-copy">
                <span className="action-tile-all-title">All Events</span>
                <span className="action-tile-all-sub">
                  Total across all action categories (resets action filter)
                </span>
              </span>
              <span className="mono action-tile-all-count">{dataset.events.length}</span>
            </button>

            <span className="action-categories-caption">Filter by action category</span>

            <div className="action-tile-grid" role="group" aria-label="Filter by Action">
              {BENTO_ACTION_ORDER.map((action) => {
                const selected = filters.action === action;
                return (
                  <button
                    key={action}
                    type="button"
                    data-action={action}
                    className={`action-tile-btn${selected ? ' is-active' : ''}`}
                    aria-pressed={selected}
                    onClick={() => toggleActionFilter(action)}
                  >
                    <span className="action-tile-left">
                      <span className="pill-dot" data-action={action} aria-hidden="true" />
                      <span>{action}</span>
                    </span>
                    <span className="mono action-tile-count">{byAction.get(action) ?? 0}</span>
                  </button>
                );
              })}

              <button
                type="button"
                className={`action-tile-btn action-tile-starred${
                  filters.starredOnly ? ' is-active' : ''
                }`}
                aria-pressed={filters.starredOnly}
                onClick={() =>
                  onUpdateFilters({
                    starredOnly: !filters.starredOnly,
                    action: '',
                  })
                }
              >
                <span className="action-tile-left">
                  <span aria-hidden="true">&#9733;</span>
                  <span>Starred</span>
                </span>
                <span className="mono action-tile-count">{starredCount}</span>
              </button>
            </div>
          </div>

          <div className="bento-card trend-bento-card">
            <div className="bento-card-header">
              <div className="bento-title-stack">
                <h2 className="bento-card-title">Daily Activity Trend</h2>
                <p className="bento-card-explain">
                  Measures audit events recorded per calendar day. Click any day to filter the feed.
                </p>
              </div>
              <div className="trend-header-meta">
                <span className="mono bento-card-subtitle">
                  {activeSingleDay
                    ? `Filtered: ${activeSingleDay}`
                    : insight.peakDayLabel
                      ? `Peak ${insight.peakDayLabel} (${insight.peakDayCount}) · Avg ${insight.averagePerDay}/day`
                      : DATASET_PERIOD.label}
                </span>
                <span className="bento-hint-chip">Click day to filter</span>
              </div>
            </div>

            <div className="lollipop-axis-caption">
              <span className="mono">Events / day</span>
              {insight.averagePerDay > 0 && (
                <span className="mono trend-avg-legend">
                  <span className="trend-avg-swatch" aria-hidden="true" />
                  Daily average ({insight.averagePerDay})
                </span>
              )}
            </div>

            <div className="lollipop-plot">
              <div className="lollipop-gridlines" aria-hidden="true">
                <div className="lollipop-grid-row lollipop-grid-top">
                  <span className="mono lollipop-axis-tick">{yMax}</span>
                  <span className="lollipop-axis-line" />
                </div>
                <div className="lollipop-grid-row lollipop-grid-mid">
                  <span className="mono lollipop-axis-tick">{yMid}</span>
                  <span className="lollipop-axis-line" />
                </div>
                <div className="lollipop-grid-row lollipop-grid-base">
                  <span className="mono lollipop-axis-tick">0</span>
                  <span className="lollipop-axis-line" />
                </div>
                {insight.averagePerDay > 0 && (
                  <div className="lollipop-avg-line" style={{ bottom: `${avgPct}%` }} />
                )}
              </div>

              <div
                className="trend-chart"
                role="group"
                aria-label="Daily activity trend"
              >
                {dailySeries.map((point) => {
                  const isSelectedDay = activeSingleDay === point.dateKey;
                  const totalPct = Math.max(
                    6,
                    Math.min(100, Math.round((point.totalCount / yMax) * 100)),
                  );
                  const fillPct =
                    point.filteredCount === 0
                      ? 0
                      : Math.max(6, Math.min(100, Math.round((point.filteredCount / yMax) * 100)));

                  return (
                    <button
                      key={point.dateKey}
                      type="button"
                      className={`trend-bar-btn${isSelectedDay ? ' is-selected' : ''}${
                        point.isToday ? ' is-today' : ''
                      }`}
                      aria-pressed={isSelectedDay}
                      title={`${point.label}: ${point.filteredCount} events (of ${point.totalCount} total). Click to filter.`}
                      onClick={() =>
                        onUpdateFilters(
                          isSelectedDay
                            ? { dateFrom: '', dateTo: '' }
                            : { dateFrom: point.dateKey, dateTo: point.dateKey },
                        )
                      }
                    >
                      <span className="mono trend-bar-count">{point.filteredCount}</span>
                      <span className="lollipop-track" aria-hidden="true">
                        <span
                          className="lollipop-total-stem"
                          style={{ height: `${totalPct}%` }}
                        />
                        <span
                          className="lollipop-total-dot"
                          style={{ bottom: `${totalPct}%` }}
                        />
                        {fillPct > 0 && (
                          <>
                            <span
                              className="lollipop-fill-stem"
                              style={{ height: `${fillPct}%` }}
                            />
                            <span
                              className="lollipop-fill-dot"
                              style={{ bottom: `${fillPct}%` }}
                            />
                          </>
                        )}
                      </span>
                      <span className="trend-bar-label">
                        {point.shortLabel}
                        {point.isToday && <span className="trend-today-dot" aria-hidden="true" />}
                      </span>
                      <span className="sr-only"> — Filter {point.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="trend-xaxis-caption">
              <span className="mono">Calendar date ({DATASET_PERIOD.label})</span>
            </div>
          </div>
        </div>

        {/* E & F: Users & Activity + Record Types */}
        <div className="bento-bottom-row">
          <div className="bento-card user-bento-card">
            <div className="bento-card-header">
              <div className="bento-title-stack">
                <h2 className="bento-card-title">Users &amp; Activity</h2>
                <p className="bento-card-explain">
                  Team members who performed recorded actions. Click any person to filter the Audit Trail.
                </p>
              </div>
              <button
                type="button"
                className="bento-link-btn"
                onClick={onOpenUsers}
              >
                Open directory &rarr;
              </button>
            </div>

            <div
              className="user-activity-list"
              role="group"
              aria-label="Filter Audit Trail by User"
            >
              {userActivity.map((item) => {
                const profile = getUserProfile(item.user);
                const selected = filters.user === item.user;
                const visibleCount = filteredByUser.get(item.user) ?? 0;
                const barWidth = Math.round((visibleCount / maxUserCount) * 100);
                const totalWidth = Math.round((item.count / maxUserCount) * 100);

                return (
                  <button
                    key={item.user}
                    type="button"
                    className={`user-bar-row${selected ? ' is-selected' : ''}`}
                    aria-pressed={selected}
                    title={`${item.user} (${profile.role}, ${profile.department}): ${item.count} events. Click to view in Audit Trail.`}
                    onClick={() => onFilterAuditTrail({ user: item.user })}
                  >
                    <span className="user-bar-identity">
                      <span className="user-monogram-sm" aria-hidden="true">
                        {profile.initials}
                      </span>
                      <span className="user-bar-text">
                        <span className="user-bar-name-text">{item.user}</span>
                        <span className="user-bar-role-text">{profile.role}</span>
                      </span>
                    </span>
                    <span className="user-bar-track" aria-hidden="true">
                      <span
                        className="user-bar-total"
                        style={{ width: `${totalWidth}%` }}
                      />
                      <span
                        className="user-bar-fill"
                        style={{ width: `${barWidth}%` }}
                      />
                    </span>
                    <span className="mono user-bar-meta">
                      {visibleCount}{' '}
                      <span className="user-bar-pct">&middot; {item.percentage}%</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bento-card record-bento-card">
            <div className="bento-card-header">
              <div className="bento-title-stack">
                <h2 className="bento-card-title">Record Types</h2>
                <p className="bento-card-explain">
                  Categories of financial documents tracked in the audit log. Click any type to filter.
                </p>
              </div>
              <span className="mono bento-card-meta">{recordTypeDist.length} categories</span>
            </div>

            <div
              className="record-type-list"
              role="group"
              aria-label="Filter by Record Type"
            >
              {recordTypeDist.map((item) => {
                const selected = filters.recordType === item.recordType;
                const visibleCount = filteredByRecordType.get(item.recordType) ?? 0;
                const totalWidth = Math.round((item.count / maxRecordTypeCount) * 100);
                const fillWidth = Math.round((visibleCount / maxRecordTypeCount) * 100);
                const description = RECORD_TYPE_DESCRIPTIONS[item.recordType];

                return (
                  <button
                    key={item.recordType}
                    type="button"
                    className={`record-type-row${selected ? ' is-selected' : ''}`}
                    aria-pressed={selected}
                    title={`${item.recordType}: ${description}`}
                    onClick={() =>
                      onUpdateFilters({ recordType: selected ? '' : item.recordType })
                    }
                  >
                    <span className="record-type-copy">
                      <span className="record-type-label">{item.recordType}</span>
                      <span className="record-type-desc">{description}</span>
                    </span>
                    <span className="record-type-track" aria-hidden="true">
                      <span
                        className="record-type-total"
                        style={{ width: `${totalWidth}%` }}
                      />
                      <span
                        className="record-type-fill"
                        style={{ width: `${fillWidth}%` }}
                      />
                    </span>
                    <span className="mono record-type-count">
                      {visibleCount}{' '}
                      <span className="record-type-pct">&middot; {item.percentage}%</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

interface UsersActivityViewProps {
  events: readonly AuditEvent[];
  activeUserFilter: string;
  onFilterUserInAuditTrail: (userName: string) => void;
  onOpenAuditTrail: () => void;
}

export function UsersActivityView({
  events,
  activeUserFilter,
  onFilterUserInAuditTrail,
  onOpenAuditTrail,
}: UsersActivityViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [sortBy, setSortBy] = useState<'activity' | 'name'>('activity');

  const summaries = useMemo(() => buildUserDirectorySummaries(events), [events]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const item of summaries) {
      set.add(item.department);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [summaries]);

  const visibleUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = summaries.filter((item) => {
      if (departmentFilter && item.department !== departmentFilter) {
        return false;
      }
      if (q.length > 0) {
        const hay = `${item.user} ${item.role} ${item.department} ${item.focusArea}`.toLowerCase();
        if (!hay.includes(q)) {
          return false;
        }
      }
      return true;
    });

    if (sortBy === 'name') {
      return [...filtered].sort((a, b) => a.user.localeCompare(b.user));
    }
    return filtered;
  }, [summaries, searchQuery, departmentFilter, sortBy]);

  return (
    <section className="users-directory-view" aria-label="Users and activity directory">
      <div className="demo-identity-notice" role="note">
        <strong>Demonstration Identities:</strong> These user profiles are fictional synthetic
        finance operations users created for showcase and filtering workflows — not real people.
      </div>

      <div className="users-toolbar">
        <div className="search-input-wrap">
          <SearchIcon />
          <label htmlFor="users-search-input" className="sr-only">
            Search users by name, role, or department
          </label>
          <input
            id="users-search-input"
            type="search"
            className="search-input"
            placeholder="Search users by name, role, or department..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="users-toolbar-controls">
          <div className="filter-field users-dept-field">
            <label htmlFor="users-dept-select" className="sr-only">
              Filter by department
            </label>
            <select
              id="users-dept-select"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
            >
              <option value="">All departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-field users-sort-field">
            <label htmlFor="users-sort-select" className="sr-only">
              Sort users
            </label>
            <select
              id="users-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'activity' | 'name')}
            >
              <option value="activity">Sort: Most active</option>
              <option value="name">Sort: Name (A–Z)</option>
            </select>
          </div>
        </div>
      </div>

      {visibleUsers.length === 0 ? (
        <div className="empty-state">
          <h2>No matching team members</h2>
          <p>Try clearing the search query or choosing another department.</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setSearchQuery('');
              setDepartmentFilter('');
            }}
          >
            Reset Directory Filters
          </button>
        </div>
      ) : (
        <div className="users-directory-grid">
          {visibleUsers.map((summary) => {
            const isActiveFilter = activeUserFilter === summary.user;
            return (
              <article
                key={summary.user}
                className={`user-directory-card${isActiveFilter ? ' is-filtered' : ''}`}
              >
                <div className="user-card-head">
                  <div className="user-card-identity">
                    <span className="user-avatar-lg" aria-hidden="true">
                      {summary.initials}
                    </span>
                    <div>
                      <h2 className="user-card-name">{summary.user}</h2>
                      <p className="user-card-role">
                        {summary.role} &middot; {summary.department}
                      </p>
                    </div>
                  </div>
                  <div className="user-card-total">
                    <span className="user-card-count">{summary.count}</span>
                    <span className="user-card-share">{summary.percentage}% of log</span>
                  </div>
                </div>

                <p className="user-card-focus">{summary.focusArea}</p>

                <div className="user-card-bar-track" aria-hidden="true">
                  <span
                    className="user-card-bar-fill"
                    style={{ width: `${Math.min(100, Math.round(summary.percentage * 4.5))}%` }}
                  />
                </div>

                <div className="user-action-pills" aria-label={`Action breakdown for ${summary.user}`}>
                  {BENTO_ACTION_ORDER.map((action) => (
                    <span key={action} className="user-action-stat">
                      <span>{action}</span>
                      <strong className="mono">{summary.actionCounts[action]}</strong>
                    </span>
                  ))}
                </div>

                <div className="user-card-footer">
                  <span className="mono user-card-latest">
                    {summary.latestTimestamp
                      ? `Latest: ${getDynamicDateLabel(summary.latestTimestamp)} ${formatEventClock(
                          summary.latestTimestamp,
                        )}`
                      : 'No recent events'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary user-filter-btn"
                    onClick={() => onFilterUserInAuditTrail(summary.user)}
                  >
                    Filter Audit Trail
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="users-directory-footer">
        <button type="button" className="btn btn-ghost" onClick={onOpenAuditTrail}>
          Return to full Audit Trail
        </button>
      </div>
    </section>
  );
}

interface FilterBarProps {
  filters: FilterState;
  filtersOpen: boolean;
  users: string[];
  totalCount: number;
  filteredCount: number;
  selectionMode: boolean;
  hideStarredToggle?: boolean;
  onToggleFiltersOpen: () => void;
  onEnterSelectionMode: () => void;
  onExitSelectionMode: () => void;
  onUpdateFilters: (patch: Partial<FilterState>) => void;
  onClearFilters: () => void;
}

export function FilterBar({
  filters,
  filtersOpen,
  users,
  totalCount,
  filteredCount,
  selectionMode,
  hideStarredToggle = false,
  onToggleFiltersOpen,
  onEnterSelectionMode,
  onExitSelectionMode,
  onUpdateFilters,
  onClearFilters,
}: FilterBarProps) {
  const panelFilterCount = countPanelFilters(filters, !hideStarredToggle);
  const chips = useMemo(
    () => getActiveFilterChips(filters, { includeStarred: !hideStarredToggle }),
    [filters, hideStarredToggle],
  );
  const invertedDates = Boolean(
    filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo,
  );

  return (
    <section className="filter-bar" aria-label="Search and filter audit events">
      <div className="filter-primary-row">
        <div className="search-input-wrap">
          <SearchIcon />
          <label htmlFor="audit-search-input" className="sr-only">
            Search audit events
          </label>
          <input
            id="audit-search-input"
            type="search"
            className="search-input"
            placeholder="Search by user, record ID, or keyword..."
            value={filters.search}
            onChange={(e) => onUpdateFilters({ search: e.target.value })}
          />
        </div>

        <div className="filter-actions">
          <button
            type="button"
            className={`btn btn-secondary filter-toggle-btn${
              filtersOpen || panelFilterCount > 0 ? ' active' : ''
            }`}
            aria-expanded={filtersOpen}
            aria-controls="audit-filters-panel"
            onClick={onToggleFiltersOpen}
          >
            <svg
              className="btn-inline-icon"
              viewBox="0 0 18 18"
              width="15"
              height="15"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M2.75 4.5h12.5l-4.75 5.3v3.95l-3 1.5V9.8L2.75 4.5z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
            <span>Filter</span>
            {panelFilterCount > 0 && (
              <span className="btn-count-badge">{panelFilterCount}</span>
            )}
          </button>

          {selectionMode ? (
            <button
              type="button"
              className="btn btn-secondary active"
              onClick={onExitSelectionMode}
            >
              Exit Selection
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={filteredCount === 0 && totalCount === 0}
              onClick={onEnterSelectionMode}
            >
              Select Records
            </button>
          )}
        </div>
      </div>

      {chips.length > 0 && (
        <div className="filter-chips-row" role="region" aria-label="Applied filters">
          <FilterChipsList chips={chips} onUpdateFilters={onUpdateFilters} />
          <button type="button" className="btn btn-ghost btn-compact" onClick={onClearFilters}>
            Clear All
          </button>
        </div>
      )}

      {filtersOpen && (
        <div id="audit-filters-panel" className="filter-drawer-panel">
          <div className="filter-controls-grid">
            <div className="filter-field">
              <label htmlFor="filter-user">User</label>
              <select
                id="filter-user"
                value={filters.user}
                onChange={(e) => onUpdateFilters({ user: e.target.value })}
              >
                <option value="">All users</option>
                {users.map((user) => (
                  <option key={user} value={user}>
                    {user}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="filter-action">Action</label>
              <select
                id="filter-action"
                value={filters.action}
                onChange={(e) =>
                  onUpdateFilters({ action: e.target.value as AuditAction | '' })
                }
              >
                <option value="">All actions</option>
                {AUDIT_ACTIONS.map((action) => (
                  <option key={action} value={action}>
                    {action}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="filter-record-type">Record Type</label>
              <select
                id="filter-record-type"
                value={filters.recordType}
                onChange={(e) =>
                  onUpdateFilters({ recordType: e.target.value as RecordType | '' })
                }
              >
                <option value="">All record types</option>
                {RECORD_TYPES.map((recordType) => (
                  <option key={recordType} value={recordType}>
                    {recordType}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="filter-date-from">From Date</label>
              <input
                id="filter-date-from"
                type="date"
                value={filters.dateFrom}
                onChange={(e) => onUpdateFilters({ dateFrom: e.target.value })}
              />
            </div>

            <div className="filter-field">
              <label htmlFor="filter-date-to">To Date</label>
              <input
                id="filter-date-to"
                type="date"
                value={filters.dateTo}
                onChange={(e) => onUpdateFilters({ dateTo: e.target.value })}
              />
            </div>
          </div>

          <div className="filter-drawer-footer">
            {!hideStarredToggle ? (
              <label className="filter-starred-checkbox">
                <input
                  type="checkbox"
                  className="row-select-checkbox"
                  checked={filters.starredOnly}
                  onChange={(e) => onUpdateFilters({ starredOnly: e.target.checked })}
                />
                <span>Show starred events only</span>
              </label>
            ) : (
              <span className="filter-drawer-hint">Viewing starred records</span>
            )}

            <div className="filter-drawer-actions">
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={onToggleFiltersOpen}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="filter-status-line">
        <div className="filter-status-left">
          <span>
            Showing <strong>{filteredCount}</strong> of {totalCount} events
          </span>
          {!selectionMode && (
            <span className="interaction-tip">
              Click any event to inspect changes
            </span>
          )}
        </div>

        {invertedDates && (
          <span className="active-filter-hint">
            From Date is after To Date (0 results)
          </span>
        )}
      </div>
    </section>
  );
}

interface BulkActionBarProps {
  selectedCount: number;
  visibleSelectedCount: number;
  filteredCount: number;
  allVisibleSelected: boolean;
  someVisibleSelected: boolean;
  onToggleSelectAllVisible: () => void;
  onExportSelected: () => void;
  onRemoveSelected: () => void;
  onClearSelection: () => void;
  onExitSelection: () => void;
}

export function BulkActionBar({
  selectedCount,
  visibleSelectedCount,
  filteredCount,
  allVisibleSelected,
  someVisibleSelected,
  onToggleSelectAllVisible,
  onExportSelected,
  onRemoveSelected,
  onClearSelection,
  onExitSelection,
}: BulkActionBarProps) {
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected && !allVisibleSelected;
    }
  }, [someVisibleSelected, allVisibleSelected]);

  return (
    <section
      className="bulk-action-bar"
      role="region"
      aria-label="Bulk actions for selected records"
    >
      <div className="bulk-action-left">
        <label className="bulk-select-all-control">
          <input
            ref={selectAllRef}
            type="checkbox"
            className="row-select-checkbox"
            aria-label="Select all visible records"
            disabled={filteredCount === 0}
            checked={allVisibleSelected}
            onChange={onToggleSelectAllVisible}
          />
          <span>Select All ({filteredCount})</span>
        </label>

        <div className="bulk-action-summary">
          <span className="bulk-count-badge">{selectedCount}</span>
          <div>
            <strong className="bulk-title">
              {selectedCount === 0
                ? 'Selection mode active'
                : `${selectedCount} ${selectedCount === 1 ? 'record' : 'records'} selected`}
            </strong>
            {selectedCount > 0 && visibleSelectedCount !== selectedCount && (
              <span className="bulk-subtitle">
                {' '}
                ({visibleSelectedCount} visible in current view)
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="bulk-action-buttons">
        <button
          type="button"
          className="btn btn-primary"
          aria-haspopup="dialog"
          disabled={selectedCount === 0}
          onClick={onExportSelected}
        >
          Export Selected
        </button>
        <button
          type="button"
          className="btn btn-danger"
          aria-haspopup="dialog"
          disabled={selectedCount === 0}
          onClick={onRemoveSelected}
        >
          Remove Selected
        </button>
        {selectedCount > 0 && (
          <button
            type="button"
            className="btn btn-ink-ghost"
            onClick={onClearSelection}
          >
            Clear Selection
          </button>
        )}
        <button
          type="button"
          className="btn btn-ink-ghost"
          onClick={onExitSelection}
        >
          Exit Selection
        </button>
      </div>
    </section>
  );
}

interface SessionToastProps {
  message: string;
  canUndo: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}

export function SessionToast({
  message,
  canUndo,
  onUndo,
  onDismiss,
}: SessionToastProps) {
  return (
    <div className="session-toast" role="status" aria-live="polite">
      <div className="session-toast-content">
        <span className="session-toast-dot" aria-hidden="true" />
        <span>{message}</span>
      </div>
      <div className="session-toast-actions">
        {canUndo && (
          <button type="button" className="btn btn-secondary" onClick={onUndo}>
            Undo
          </button>
        )}
        <button
          type="button"
          className="btn btn-ghost"
          aria-label="Dismiss notification"
          onClick={onDismiss}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

interface EventEntryProps {
  event: AuditEvent;
  rowIndex: number;
  selectionMode: boolean;
  isSelected: boolean;
  isStarred: boolean;
  isExpanded: boolean;
  onToggleSelect: (eventId: string) => void;
  onLongPressSelect: (eventId: string) => void;
  onToggleStar: (eventId: string) => void;
  onToggleExpand: (eventId: string) => void;
  onContextMenu: (e: MouseEvent<HTMLElement>, eventId: string) => void;
}

const LONG_PRESS_DURATION_MS = 480;
const LONG_PRESS_MOVE_TOLERANCE_PX = 10;

export function EventEntry({
  event,
  rowIndex,
  selectionMode,
  isSelected,
  isStarred,
  isExpanded,
  onToggleSelect,
  onLongPressSelect,
  onToggleStar,
  onToggleExpand,
  onContextMenu,
}: EventEntryProps) {
  const detailId = `event-details-${event.id}`;
  const pressRef = useRef<{ x: number; y: number; timerId: number } | null>(null);
  const suppressClickRef = useRef(false);
  const staggerStyle = {
    '--row-index': Math.min(rowIndex, 12),
  } as CSSProperties;

  const clearLongPress = () => {
    if (pressRef.current !== null) {
      window.clearTimeout(pressRef.current.timerId);
      pressRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearLongPress();
    };
  }, []);

  const handlePointerDown = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'touch') {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, a, .event-detail-drawer')) {
      return;
    }
    clearLongPress();
    const startX = e.clientX;
    const startY = e.clientY;
    const timerId = window.setTimeout(() => {
      pressRef.current = null;
      suppressClickRef.current = true;
      onLongPressSelect(event.id);
    }, LONG_PRESS_DURATION_MS);

    pressRef.current = { x: startX, y: startY, timerId };
  };

  const handlePointerMove = (e: PointerEvent<HTMLElement>) => {
    if (!pressRef.current || e.pointerType !== 'touch') {
      return;
    }
    const dx = e.clientX - pressRef.current.x;
    const dy = e.clientY - pressRef.current.y;
    if (Math.hypot(dx, dy) > LONG_PRESS_MOVE_TOLERANCE_PX) {
      clearLongPress();
    }
  };

  const handleRowClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (selectionMode) {
      onToggleSelect(event.id);
    } else {
      onToggleExpand(event.id);
    }
  };

  return (
    <article
      style={staggerStyle}
      className={`event-entry${isSelected ? ' is-selected' : ''}${
        isStarred ? ' is-starred' : ''
      }${isExpanded ? ' is-expanded' : ''}${selectionMode ? ' is-selection-mode' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={clearLongPress}
      onPointerCancel={clearLongPress}
      onClick={handleRowClick}
      onContextMenu={(e) => {
        clearLongPress();
        onContextMenu(e, event.id);
      }}
    >
      <span
        className="event-marker"
        data-action={event.action}
        aria-hidden="true"
      />

      <div className="event-entry-main">
        <div
          className="event-controls"
          onClick={(e) => e.stopPropagation()}
        >
          {selectionMode && (
            <input
              type="checkbox"
              className="row-select-checkbox"
              checked={isSelected}
              aria-label={`Select event ${event.id}`}
              onChange={() => onToggleSelect(event.id)}
            />
          )}
          <button
            type="button"
            className={`star-btn${isStarred ? ' starred' : ''}`}
            aria-pressed={isStarred}
            aria-label={isStarred ? `Unstar event ${event.id}` : `Star event ${event.id}`}
            title={isStarred ? 'Unstar event' : 'Star event'}
            onClick={() => onToggleStar(event.id)}
          >
            {isStarred ? '\u2605' : '\u2606'}
          </button>
          <time className="mono event-time" dateTime={event.timestamp} title={event.timestamp}>
            {formatEventClock(event.timestamp)}
          </time>
        </div>

        <div className="event-content">
          <div className="event-headline">
            <span className="event-actor">
              <span className="user-monogram" aria-hidden="true">
                {getUserInitials(event.user)}
              </span>
              <span className="event-user">{event.user}</span>
            </span>

            <span className="action-badge" data-action={event.action}>
              {event.action}
            </span>

            <span className="event-target">
              <span className="record-type-text">{event.recordType}</span>
              <span className="mono record-id-chip">{event.recordId}</span>
            </span>
          </div>

          <p className="event-summary">{formatSummaryArrow(event.summary)}</p>
        </div>

        <button
          type="button"
          className="expand-btn"
          aria-expanded={isExpanded}
          aria-controls={detailId}
          onClick={(e) => {
            e.stopPropagation();
            onToggleExpand(event.id);
          }}
        >
          <span>
            {event.changes.length} {event.changes.length === 1 ? 'field' : 'fields'}{' '}
            <span aria-hidden="true">{isExpanded ? '\u25B2' : '\u25BC'}</span>
          </span>
          <span className="sr-only">
            {' '}
            — {isExpanded ? 'Collapse' : 'Expand'} details for {event.id}
          </span>
        </button>
      </div>

      {isExpanded && (
        <div
          id={detailId}
          className="event-detail-drawer"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="detail-card">
            <div className="detail-meta-grid">
              <div>
                <span className="detail-label">Event ID</span>
                <span className="detail-value mono">{event.id}</span>
              </div>
              <div>
                <span className="detail-label">Original Timestamp</span>
                <span className="detail-value mono">{event.timestamp}</span>
              </div>
              <div>
                <span className="detail-label">Department</span>
                <span className="detail-value">{event.department ?? 'Not specified'}</span>
              </div>
              <div>
                <span className="detail-label">Source</span>
                <span className="detail-value">
                  {event.source === 'synthetic' ? 'Workspace' : 'Imported'}
                </span>
              </div>
            </div>

            {event.notes && (
              <p className="detail-notes">
                <strong>Notes:</strong> {event.notes}
              </p>
            )}

            <div className="detail-changes-wrap">
              <h4 className="detail-subheading">Changed Fields</h4>
              {event.changes.length === 0 ? (
                <p className="detail-empty">No field-level changes recorded.</p>
              ) : (
                <div className="diff-ledger">
                  <div className="diff-ledger-header" aria-hidden="true">
                    <span>Field</span>
                    <span>Before</span>
                    <span>After</span>
                  </div>
                  {event.changes.map((change, index) => (
                    <div
                      key={`${event.id}-${change.field}-${index}`}
                      className="diff-ledger-row"
                    >
                      <span className="mono detail-change-field">{change.field}</span>
                      <span className="diff-before-cell">
                        <span className="diff-chip diff-before">
                          {change.before ?? '\u2014'}
                        </span>
                        <span className="diff-arrow" aria-hidden="true">
                          &rarr;
                        </span>
                      </span>
                      <span className="diff-after-cell">
                        <span className="diff-chip diff-after">
                          {change.after ?? '\u2014'}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

interface ActivityFeedProps {
  groups: DateGroup[];
  selectionMode: boolean;
  selectedIds: ReadonlySet<string>;
  starredIds: ReadonlySet<string>;
  expandedIds: ReadonlySet<string>;
  hasFilters: boolean;
  emptyMode?: 'default' | 'starred';
  onToggleSelect: (eventId: string) => void;
  onToggleSelectGroup: (events: readonly AuditEvent[]) => void;
  onLongPressSelect: (eventId: string) => void;
  onToggleStar: (eventId: string) => void;
  onToggleExpand: (eventId: string) => void;
  onClearFilters: () => void;
  onOpenAuditTrail: () => void;
  onOpenContextMenu: (e: MouseEvent<HTMLElement>, eventId: string) => void;
}

export function ActivityFeed({
  groups,
  selectionMode,
  selectedIds,
  starredIds,
  expandedIds,
  hasFilters,
  emptyMode = 'default',
  onToggleSelect,
  onToggleSelectGroup,
  onLongPressSelect,
  onToggleStar,
  onToggleExpand,
  onClearFilters,
  onOpenAuditTrail,
  onOpenContextMenu,
}: ActivityFeedProps) {
  if (groups.length === 0) {
    if (emptyMode === 'starred' && !hasFilters) {
      return (
        <section className="empty-state" aria-label="Starred events list">
          <h2>No starred events yet</h2>
          <p>
            Click the star icon on any audit event to bookmark it here for follow-up or review.
          </p>
          <button type="button" className="btn btn-primary" onClick={onOpenAuditTrail}>
            Browse Audit Trail
          </button>
        </section>
      );
    }

    return (
      <section className="empty-state" aria-label="Audit trail activity feed">
        <h2>No matching audit events</h2>
        <p>
          Try adjusting your search keywords, date range, or filter selections.
        </p>
        {hasFilters && (
          <button type="button" className="btn btn-primary" onClick={onClearFilters}>
            Clear All Filters
          </button>
        )}
      </section>
    );
  }

  return (
    <section className="editorial-feed" aria-label="Audit trail activity feed">
      {groups.map((group) => {
        const isRelativeDay = group.label === 'Today' || group.label === 'Yesterday';
        const isToday = group.label === 'Today';
        const groupTz =
          group.events.length > 0 ? getLocalTimezoneLabel(group.events[0].timestamp) : '';
        const groupAllSelected =
          group.events.length > 0 &&
          group.events.every((event) => selectedIds.has(event.id));

        return (
          <section key={group.dateKey} className="date-group-section">
            <aside className="date-group-aside">
              <div className="date-group-sticky">
                <div className="date-group-title-row">
                  {isToday && <span className="date-today-dot" aria-hidden="true" />}
                  <h2 className="date-group-title">{group.label}</h2>
                </div>

                <div className="date-group-meta">
                  <span className="mono date-group-count">
                    {group.count} {group.count === 1 ? 'event' : 'events'}
                    {groupTz ? ` \u00B7 ${groupTz}` : ''}
                  </span>
                  {isRelativeDay && group.dateKey !== 'invalid' && (
                    <span className="mono date-group-key">{group.dateKey}</span>
                  )}
                </div>

                {selectionMode && (
                  <label className="group-select-label">
                    <input
                      type="checkbox"
                      className="row-select-checkbox"
                      checked={groupAllSelected}
                      aria-label={`Select all events in ${group.label}`}
                      onChange={() => onToggleSelectGroup(group.events)}
                    />
                    <span>Select day</span>
                  </label>
                )}
              </div>
            </aside>

            <div className="event-stream">
              {group.events.map((event, index) => (
                <EventEntry
                  key={event.id}
                  event={event}
                  rowIndex={index}
                  selectionMode={selectionMode}
                  isSelected={selectedIds.has(event.id)}
                  isStarred={starredIds.has(event.id)}
                  isExpanded={expandedIds.has(event.id)}
                  onToggleSelect={onToggleSelect}
                  onLongPressSelect={onLongPressSelect}
                  onToggleStar={onToggleStar}
                  onToggleExpand={onToggleExpand}
                  onContextMenu={onOpenContextMenu}
                />
              ))}
            </div>
          </section>
        );
      })}
    </section>
  );
}

interface RowContextMenuProps {
  eventId: string;
  x: number;
  y: number;
  isSelected: boolean;
  isStarred: boolean;
  isExpanded: boolean;
  onToggleSelect: (eventId: string) => void;
  onToggleStar: (eventId: string) => void;
  onToggleExpand: (eventId: string) => void;
  onClose: () => void;
}

export function RowContextMenu({
  eventId,
  x,
  y,
  isSelected,
  isStarred,
  isExpanded,
  onToggleSelect,
  onToggleStar,
  onToggleExpand,
  onClose,
}: RowContextMenuProps) {
  useEffect(() => {
    const openedAt = performance.now();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    const handleClickDismiss = () => {
      if (performance.now() - openedAt < 80) {
        return;
      }
      onClose();
    };
    const handleScrollDismiss = () => {
      if (performance.now() - openedAt < 150) {
        return;
      }
      onClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('click', handleClickDismiss);
    window.addEventListener('scroll', handleScrollDismiss, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('click', handleClickDismiss);
      window.removeEventListener('scroll', handleScrollDismiss, true);
    };
  }, [onClose]);

  const left = typeof window !== 'undefined' ? Math.min(x, window.innerWidth - 210) : x;
  const top = typeof window !== 'undefined' ? Math.min(y, window.innerHeight - 145) : y;

  return (
    <div
      className="context-menu"
      role="menu"
      aria-label={`Actions for ${eventId}`}
      style={{ left: `${Math.max(8, left)}px`, top: `${Math.max(8, top)}px` }}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        role="menuitem"
        className="context-menu-item"
        onClick={() => {
          onToggleSelect(eventId);
          onClose();
        }}
      >
        {isSelected ? 'Deselect record' : 'Select record'}
      </button>
      <button
        type="button"
        role="menuitem"
        className="context-menu-item"
        onClick={() => {
          onToggleStar(eventId);
          onClose();
        }}
      >
        {isStarred ? '\u2606 Unstar event' : '\u2605 Star event'}
      </button>
      <button
        type="button"
        role="menuitem"
        className="context-menu-item"
        onClick={() => {
          onToggleExpand(eventId);
          onClose();
        }}
      >
        {isExpanded ? 'Collapse details' : 'Expand details'}
      </button>
    </div>
  );
}
