import React, { useState } from 'react';
import type {
  AuditAction,
  AuditFilterCriteria,
  EntityType,
} from '../domain/contracts.ts';
import {
  AVAILABLE_DISPLAY_TIMEZONES,
  formatEnumLabel,
} from '../domain/normalizer.ts';

interface AuditFiltersBarProps {
  criteria: AuditFilterCriteria;
  onChange: (next: AuditFilterCriteria) => void;
  onReset: () => void;
  entityTypes: EntityType[];
  actors: string[];
  actions: AuditAction[];
  displayTimezone: string;
  onTimezoneChange: (tz: string) => void;
}

export const AuditFiltersBar: React.FC<AuditFiltersBarProps> = ({
  criteria,
  onChange,
  onReset,
  entityTypes,
  actors,
  actions,
  displayTimezone,
  onTimezoneChange,
}) => {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeFilterCount = [
    criteria.entityType && criteria.entityType !== 'ALL',
    criteria.actor && criteria.actor !== 'ALL',
    criteria.action && criteria.action !== 'ALL',
    Boolean(criteria.dateFrom),
    Boolean(criteria.dateTo),
  ].filter(Boolean).length;

  return (
    <section
      className="surface-card filters-card"
      aria-label="Audit trail filters"
    >
      <div className="filters-grid">
        <div className="field-group filter-search-group">
          <label className="field-label" htmlFor="filter-keyword">
            Search
          </label>
          <div className="search-row">
            <input
              id="filter-keyword"
              type="text"
              className="input-control"
              placeholder="Search event ID, user, record, or summary..."
              value={criteria.keyword ?? ''}
              onChange={(e) =>
                onChange({ ...criteria, keyword: e.target.value })
              }
            />
            <button
              type="button"
              className="btn btn-secondary filters-toggle-btn"
              aria-expanded={mobileFiltersOpen}
              aria-controls="secondary-filters-panel"
              onClick={() => setMobileFiltersOpen((open) => !open)}
              data-testid="mobile-filters-toggle"
            >
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="filter-count-pill">{activeFilterCount}</span>
              )}
            </button>
          </div>
        </div>

        <div
          id="secondary-filters-panel"
          className={`filters-secondary ${mobileFiltersOpen ? 'is-open' : ''}`}
        >
          <div className="field-group filter-type-group">
            <label className="field-label" htmlFor="filter-entity-type">
              Type
            </label>
            <select
              id="filter-entity-type"
              className="select-control"
              value={criteria.entityType ?? 'ALL'}
              onChange={(e) =>
                onChange({
                  ...criteria,
                  entityType: e.target.value as EntityType | 'ALL',
                })
              }
            >
              <option value="ALL">All Types</option>
              {entityTypes.map((et) => (
                <option key={et} value={et}>
                  {formatEnumLabel(et)}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group filter-user-group">
            <label className="field-label" htmlFor="filter-actor">
              User
            </label>
            <select
              id="filter-actor"
              className="select-control"
              value={criteria.actor ?? 'ALL'}
              onChange={(e) =>
                onChange({ ...criteria, actor: e.target.value || 'ALL' })
              }
            >
              <option value="ALL">All Users</option>
              {actors.map((actor) => (
                <option key={actor} value={actor}>
                  {actor}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group filter-activity-group">
            <label className="field-label" htmlFor="filter-action">
              Activity
            </label>
            <select
              id="filter-action"
              className="select-control"
              value={criteria.action ?? 'ALL'}
              onChange={(e) =>
                onChange({
                  ...criteria,
                  action: e.target.value as AuditAction | 'ALL',
                })
              }
            >
              <option value="ALL">All Activities</option>
              {actions.map((act) => (
                <option key={act} value={act}>
                  {formatEnumLabel(act)}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group filter-date-group">
            <label className="field-label" htmlFor="filter-date-from">
              From
            </label>
            <input
              id="filter-date-from"
              type="date"
              className="input-control"
              value={criteria.dateFrom ?? ''}
              onChange={(e) =>
                onChange({ ...criteria, dateFrom: e.target.value })
              }
            />
          </div>

          <div className="field-group filter-date-group">
            <label className="field-label" htmlFor="filter-date-to">
              Through
            </label>
            <input
              id="filter-date-to"
              type="date"
              className="input-control"
              value={criteria.dateTo ?? ''}
              onChange={(e) =>
                onChange({ ...criteria, dateTo: e.target.value })
              }
            />
          </div>

          <div className="field-group filter-tz-group">
            <label className="field-label" htmlFor="display-timezone">
              Timezone
            </label>
            <select
              id="display-timezone"
              className="select-control"
              value={displayTimezone}
              onChange={(e) => onTimezoneChange(e.target.value)}
            >
              {AVAILABLE_DISPLAY_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group filter-clear-group">
            <button
              type="button"
              className="btn btn-secondary filter-clear-btn"
              onClick={onReset}
              data-testid="reset-filters-btn"
            >
              Clear filters
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
