import React, { useMemo, useState } from 'react';
import {
  ALLOWED_EXPORT_FIELDS,
  type AuditEvent,
  type ExportableField,
  type ExportFormat,
} from '../domain/contracts.ts';
import { buildAuditExport } from '../domain/exportBuilder.ts';
import type { OutcomeLogger } from '../domain/outcomeLogger.ts';
import { downloadTextFile } from '../utils/download.ts';
import { Modal } from './Modal.tsx';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  filteredEvents: AuditEvent[];
  logger: OutcomeLogger;
}

const DEFAULT_SELECTED_FIELDS: ExportableField[] = [
  'eventId',
  'displayTimestamp',
  'displayTimezone',
  'sourceOccurredAt',
  'actor',
  'action',
  'entityType',
  'entityId',
  'changedFields',
];

const FIELD_LABELS: Record<ExportableField, string> = {
  eventId: 'Event ID',
  occurredAt: 'UTC Timestamp',
  displayTimestamp: 'Display Date & Time',
  displayTimezone: 'Display Timezone',
  sourceOccurredAt: 'Source Timestamp',
  sourceTimezone: 'Source Timezone',
  actor: 'User',
  action: 'Activity',
  entityType: 'Type',
  entityId: 'Record ID',
  changedFields: 'Changed Fields',
  changeSummary: 'Summary',
};

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  filteredEvents,
  logger,
}) => {
  const [selectedFields, setSelectedFields] = useState<ExportableField[]>(
    DEFAULT_SELECTED_FIELDS
  );
  const [format, setFormat] = useState<ExportFormat>('csv');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const previewOutput = useMemo(() => {
    if (selectedFields.length === 0) return null;
    try {
      return buildAuditExport(filteredEvents.slice(0, 3), {
        selectedFields,
        format,
      });
    } catch {
      return null;
    }
  }, [filteredEvents, selectedFields, format]);

  const toggleField = (field: ExportableField) => {
    setExportStatus(null);
    setSelectedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
    );
  };

  const handleDownload = () => {
    if (selectedFields.length === 0) return;
    const output = buildAuditExport(filteredEvents, {
      selectedFields,
      format,
    });

    logger.record('INFO', 'EXPORT', 'Generated allowlisted audit export', {
      format: output.format,
      rowCount: output.rowCount,
      fieldCount: output.headers.length,
    });

    downloadTextFile(output.filename, output.content, output.mimeType);

    setExportStatus(
      `Exported ${output.rowCount} rows (${output.headers.length} allowlisted columns) as ${output.filename}.`
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Export audit records"
      subtitle="Select allowlisted fields to download matching records as CSV or JSON."
      ariaLabel="Export audit records"
      testId="export-drawer"
      closeTestId="close-export-drawer"
    >
      <div className="modal-section">
        <div className="row-between">
          <span className="modal-section-title" style={{ marginBottom: 0 }}>
            1. Choose fields ({selectedFields.length}/
            {ALLOWED_EXPORT_FIELDS.length})
          </span>
          <div className="row-gap-sm">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setExportStatus(null);
                setSelectedFields([...ALLOWED_EXPORT_FIELDS]);
              }}
            >
              Select all
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setExportStatus(null);
                setSelectedFields([]);
              }}
            >
              Clear
            </button>
          </div>
        </div>

        <div className="checkbox-grid">
          {ALLOWED_EXPORT_FIELDS.map((field) => (
            <label
              key={field}
              className="checkbox-item"
              title={`Field key: ${field}`}
            >
              <input
                type="checkbox"
                checked={selectedFields.includes(field)}
                onChange={() => toggleField(field)}
                data-testid={`export-field-${field}`}
              />
              <span>{FIELD_LABELS[field]}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="modal-section">
        <span className="modal-section-title">2. Format &amp; scope</span>
        <div className="format-radio-row">
          <label className="checkbox-item">
            <input
              type="radio"
              name="export-format"
              value="csv"
              checked={format === 'csv'}
              onChange={() => {
                setExportStatus(null);
                setFormat('csv');
              }}
            />
            <span>CSV (RFC 4180, formula-safe)</span>
          </label>
          <label className="checkbox-item">
            <input
              type="radio"
              name="export-format"
              value="json"
              checked={format === 'json'}
              onChange={() => {
                setExportStatus(null);
                setFormat('json');
              }}
            />
            <span>JSON (Versioned v1.0)</span>
          </label>
        </div>
        <p
          className="text-muted-sm"
          style={{ marginTop: '10px', marginBottom: 0 }}
          data-testid="export-row-count"
        >
          Filtered records to export: {filteredEvents.length}
        </p>
      </div>

      {previewOutput && (
        <div className="modal-section">
          <span className="modal-section-title">
            3. Preview (first {Math.min(3, filteredEvents.length)} rows)
          </span>
          <pre
            className="mono code-preview"
            data-testid="export-preview-snippet"
          >
            {previewOutput.content}
          </pre>
        </div>
      )}

      {selectedFields.length === 0 && (
        <div className="alert-banner alert-warn">
          Select at least one allowlisted field to enable export.
        </div>
      )}

      {exportStatus && (
        <div className="alert-banner alert-valid" data-testid="export-success">
          {exportStatus}
        </div>
      )}

      <div className="row-end">
        <button
          type="button"
          className="btn btn-primary"
          disabled={selectedFields.length === 0 || filteredEvents.length === 0}
          onClick={handleDownload}
          data-testid="download-export-btn"
        >
          Download {format.toUpperCase()} ({filteredEvents.length} rows)
        </button>
      </div>
    </Modal>
  );
};
