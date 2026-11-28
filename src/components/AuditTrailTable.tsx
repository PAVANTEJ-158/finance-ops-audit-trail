import React from 'react';
import type { AuditEvent } from '../domain/contracts.ts';
import { formatEnumLabel } from '../domain/normalizer.ts';

interface AuditTrailTableProps {
  events: AuditEvent[];
  loading: boolean;
  error: string | null;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onRetry?: () => void;
}

export const AuditTrailTable: React.FC<AuditTrailTableProps> = ({
  events,
  loading,
  error,
  page,
  pageSize,
  onPageChange,
  onRetry,
}) => {
  if (loading) {
    return (
      <div className="surface-card state-panel" role="status">
        <h3>Loading audit trail…</h3>
        <p>Preparing records and sorting by most recent activity.</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="surface-card state-panel" role="alert">
        <h3>Unable to load audit trail</h3>
        <p>{error}</p>
        {onRetry && (
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="surface-card state-panel" data-testid="empty-audit-state">
        <h3>No matching records</h3>
        <p>
          Try adjusting your search or clearing the active filters.
        </p>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(events.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const visibleEvents = events.slice(startIdx, startIdx + pageSize);

  return (
    <div className="surface-card table-card">
      <div className="table-container">
        <table
          className="audit-table"
          aria-label="Audit trail records"
          data-testid="audit-trail-table"
        >
          <thead>
            <tr>
              <th>Event ID</th>
              <th>Date &amp; Time</th>
              <th>User</th>
              <th>Activity</th>
              <th>Record</th>
              <th>Changed Fields</th>
              <th>Summary</th>
            </tr>
          </thead>
          <tbody>
            {visibleEvents.map((ev) => (
              <tr key={ev.eventId} data-testid="audit-row">
                <td className="mono cell-nowrap">{ev.eventId}</td>
                <td className="cell-datetime">
                  <div className="datetime-primary">
                    <span className="mono">{ev.displayTimestamp}</span>
                    <span className="tz-tag">{ev.displayTimezone}</span>
                  </div>
                  <div
                    className="tz-sub"
                    title={`Original source timestamp: ${ev.sourceOccurredAt} (${ev.sourceTimezone})`}
                  >
                    Source: {ev.sourceOccurredAt}
                  </div>
                </td>
                <td className="cell-user" title={ev.actor}>
                  {ev.actor}
                </td>
                <td className="cell-nowrap">
                  <span
                    className={`badge badge-activity-${ev.action.toLowerCase()}`}
                  >
                    {formatEnumLabel(ev.action)}
                  </span>
                </td>
                <td className="cell-nowrap">
                  <span className="record-cell">
                    <span className="badge badge-neutral">
                      {formatEnumLabel(ev.entityType)}
                    </span>
                    <span className="mono record-id">{ev.entityId}</span>
                  </span>
                </td>
                <td>
                  <div className="field-chip-list">
                    {ev.changedFields.map((field) => (
                      <span key={field} className="field-chip">
                        {field}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="cell-summary">{ev.changeSummary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pagination-bar">
        <span className="pagination-summary">
          Showing {startIdx + 1}–{Math.min(startIdx + pageSize, events.length)} of{' '}
          {events.length} records
        </span>
        <div className="pagination-controls">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
          >
            Previous
          </button>
          <span className="pagination-page mono">
            Page {safePage} / {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
};
