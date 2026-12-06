import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from 'react';
import {
  DEFAULT_EXPORT_FIELDS,
  EXPORT_FIELDS,
  buildCsvExport,
  buildExportFilename,
  buildJsonExport,
  buildJsonExportPreview,
  previewImportData,
  resolveAllowedExportFields,
  triggerBrowserDownload,
  validateImportFile,
} from './logic';
import type {
  AuditEvent,
  ExportFieldKey,
  ExportFormat,
  ExportScope,
  ImportOutcomeStatus,
  ImportPreviewResult,
  ImportSummary,
} from './types';

interface HybridModalProps {
  isOpen: boolean;
  titleId: string;
  title: string;
  subtitle: string;
  onClose: () => void;
  children: ReactNode;
}

export function HybridModal({
  isOpen,
  titleId,
  title,
  subtitle,
  onClose,
  children,
}: HybridModalProps) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setExpanded(false);
      return;
    }
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className={`modal-dialog${expanded ? ' fullscreen' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id={titleId} className="modal-title">
              {title}
            </h2>
            <p className="modal-subtitle">{subtitle}</p>
          </div>
          <div className="modal-header-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? 'Compact View' : 'Full Screen'}
            </button>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

type ImportStep = 'preview' | 'confirm' | 'result';
type RowFilter = 'all' | 'eligible' | 'skipped';

interface ImportCenterModalProps {
  isOpen: boolean;
  existingIds: ReadonlySet<string>;
  onClose: () => void;
  onApplyImport: (previewSummary: ImportSummary) => ImportSummary;
}

function getOutcomeBadgeClass(status: ImportOutcomeStatus): string {
  switch (status) {
    case 'imported':
      return 'outcome-badge outcome-imported';
    case 'duplicate':
      return 'outcome-badge outcome-duplicate';
    case 'conflict':
      return 'outcome-badge outcome-conflict';
    case 'invalid':
      return 'outcome-badge outcome-invalid';
  }
}

function getOutcomeLabel(status: ImportOutcomeStatus, isFinal: boolean): string {
  if (status === 'imported') {
    return isFinal ? 'Imported' : 'Eligible';
  }
  if (status === 'duplicate') return 'Duplicate';
  if (status === 'conflict') return 'Conflict';
  return 'Invalid';
}

function ImportOutcomeStats({
  summary,
  isFinal,
}: {
  summary: ImportSummary;
  isFinal: boolean;
}) {
  const stats = [
    { label: isFinal ? 'Imported' : 'Eligible', value: summary.imported, cls: 'stat-imported' },
    { label: 'Skipped', value: summary.skipped, cls: '' },
    { label: 'Duplicate', value: summary.duplicate, cls: 'stat-duplicate' },
    { label: 'Conflict', value: summary.conflict, cls: 'stat-conflict' },
    { label: 'Invalid', value: summary.invalid, cls: 'stat-invalid' },
  ];

  return (
    <div className="outcome-counts-grid">
      {stats.map((stat) => (
        <div key={stat.label} className="outcome-stat">
          <span className="outcome-stat-label">{stat.label}</span>
          <span
            className={`outcome-stat-value${stat.cls ? ` ${stat.cls}` : ''}`}
          >
            {stat.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export function ImportCenterModal({
  isOpen,
  existingIds,
  onClose,
  onApplyImport,
}: ImportCenterModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<ImportStep>('preview');
  const [dragOver, setDragOver] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [selectedFileSize, setSelectedFileSize] = useState<number>(0);
  const [fileError, setFileError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<ImportPreviewResult | null>(null);
  const [rowFilter, setRowFilter] = useState<RowFilter>('all');
  const [confirmed, setConfirmed] = useState(false);
  const [appliedSummary, setAppliedSummary] = useState<ImportSummary | null>(null);

  const resetImportState = () => {
    setStep('preview');
    setDragOver(false);
    setSelectedFileName(null);
    setSelectedFileSize(0);
    setFileError(null);
    setPreviewResult(null);
    setRowFilter('all');
    setConfirmed(false);
    setAppliedSummary(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (!isOpen) {
      resetImportState();
    }
  }, [isOpen]);

  const processSelectedFile = async (file: File) => {
    setStep('preview');
    setConfirmed(false);
    setAppliedSummary(null);
    setRowFilter('all');
    setSelectedFileName(file.name);
    setSelectedFileSize(file.size);

    const validation = validateImportFile(file.name, file.size);
    if (!validation.ok) {
      setFileError(validation.error);
      setPreviewResult(null);
      return;
    }

    try {
      const content = await file.text();
      const result = previewImportData(content, validation.format, existingIds);
      if (!result.ok) {
        setFileError(result.fileError ?? 'Unable to parse uploaded file.');
        setPreviewResult(null);
        return;
      }
      setFileError(null);
      setPreviewResult(result);
    } catch {
      setFileError('Unable to read the selected file.');
      setPreviewResult(null);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      void processSelectedFile(file);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  };

  const handleSimulatedApply = () => {
    if (!previewResult?.summary || !confirmed) {
      return;
    }
    const reconciled = onApplyImport(previewResult.summary);
    setAppliedSummary(reconciled);
    setStep('result');
  };

  const summary = previewResult?.summary ?? null;

  const visiblePreviewRows = useMemo(() => {
    if (!summary) {
      return [];
    }
    if (rowFilter === 'eligible') {
      return summary.rows.filter((row) => row.status === 'imported');
    }
    if (rowFilter === 'skipped') {
      return summary.rows.filter((row) => row.status !== 'imported');
    }
    return summary.rows;
  }, [summary, rowFilter]);

  return (
    <HybridModal
      isOpen={isOpen}
      titleId="import-center-title"
      title="Import Center"
      subtitle="Import CSV or JSON audit records"
      onClose={onClose}
    >
      <div className="modal-stack">
        <ol className="step-indicator" aria-label="Import workflow steps">
          <li className={step === 'preview' ? 'active' : 'completed'}>1. Preview</li>
          <li
            className={
              step === 'confirm' ? 'active' : step === 'result' ? 'completed' : ''
            }
          >
            2. Confirm
          </li>
          <li className={step === 'result' ? 'active' : ''}>3. Simulated Apply</li>
        </ol>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.json,text/csv,application/json"
          className="sr-only"
          aria-label="Upload CSV or JSON audit file"
          onChange={handleFileChange}
        />

        {step !== 'result' && (
          <div
            className={`dropzone${dragOver ? ' drag-over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
          >
            {!selectedFileName ? (
              <>
                <p className="dropzone-title">
                  Drop a CSV or JSON file here
                </p>
                <p className="dropzone-hint">
                  Accepted formats: <span className="mono">.csv</span>,{' '}
                  <span className="mono">.json</span> &middot; Max 2 MB
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Browse File
                </button>
              </>
            ) : (
              <div className="selected-file-bar">
                <div>
                  <strong className="mono">{selectedFileName}</strong>{' '}
                  <span className="file-size-label">
                    ({Math.max(1, Math.round(selectedFileSize / 1024))} KB)
                  </span>
                </div>
                <div className="selected-file-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Replace File
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={resetImportState}
                  >
                    Remove
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {fileError && (
          <div className="status-banner error" role="alert">
            {fileError}
          </div>
        )}

        {step === 'preview' && summary && (
          <div className="workflow-section">
            <div className="readonly-banner">
              <strong>Read-only preview:</strong> No records have been added yet.
            </div>

            <ImportOutcomeStats summary={summary} isFinal={false} />

            <div className="row-filter-bar">
              <span className="row-filter-label">Inspect rows ({summary.totalRows} total):</span>
              <div className="row-filter-buttons">
                <button
                  type="button"
                  className={`btn btn-secondary${rowFilter === 'all' ? ' active' : ''}`}
                  onClick={() => setRowFilter('all')}
                >
                  All ({summary.totalRows})
                </button>
                <button
                  type="button"
                  className={`btn btn-secondary${rowFilter === 'eligible' ? ' active' : ''}`}
                  onClick={() => setRowFilter('eligible')}
                >
                  Eligible ({summary.imported})
                </button>
                <button
                  type="button"
                  className={`btn btn-secondary${rowFilter === 'skipped' ? ' active' : ''}`}
                  onClick={() => setRowFilter('skipped')}
                >
                  Issues / Skipped ({summary.skipped})
                </button>
              </div>
            </div>

            <div className="modal-table-wrap">
              <table className="outcome-table">
                <thead>
                  <tr>
                    <th scope="col">Row</th>
                    <th scope="col">Event ID</th>
                    <th scope="col">Status</th>
                    <th scope="col">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePreviewRows.map((row) => (
                    <tr key={`${row.rowNumber}-${row.id}`}>
                      <td className="mono">{row.rowNumber}</td>
                      <td className="mono">{row.id}</td>
                      <td>
                        <span className={getOutcomeBadgeClass(row.status)}>
                          {getOutcomeLabel(row.status, false)}
                        </span>
                      </td>
                      <td>{row.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <details className="more-details">
              <summary>More details</summary>
              <div className="more-details-body">
                <p>
                  <strong>Format:</strong> {previewResult?.format.toUpperCase()} &middot;{' '}
                  <strong>Detected fields:</strong>{' '}
                  <span className="mono">
                    {previewResult?.detectedHeaders.join(', ') || 'None'}
                  </span>
                </p>
                <p>
                  <strong>Policy:</strong> camelCase and snake_case keys are normalized into
                  the standard <span className="mono">AuditEvent</span> schema. Duplicate IDs
                  within the file and IDs matching any of the {existingIds.size} existing
                  dataset events are skipped.
                </p>
              </div>
            </details>

            <div className="modal-footer-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={summary.imported === 0}
                onClick={() => setStep('confirm')}
              >
                Continue to Confirm ({summary.imported} eligible)
              </button>
            </div>
          </div>
        )}

        {step === 'confirm' && summary && (
          <div className="workflow-section">
            <div className="confirm-panel">
              <h3>Confirm Simulated Apply</h3>
              <p>
                <strong>{summary.imported}</strong> valid{' '}
                {summary.imported === 1 ? 'record' : 'records'} will be added to your
                in-memory activity feed, and <strong>{summary.skipped}</strong>{' '}
                {summary.skipped === 1 ? 'record' : 'records'} will be skipped (
                {summary.duplicate} duplicate, {summary.conflict} conflict, {summary.invalid}{' '}
                invalid).
              </p>
              <p className="confirm-disclaimer">
                Simulated apply updates your active browser session only and does not modify any external system or file.
              </p>

              <label className="confirm-checkbox-row" htmlFor="import-confirm-checkbox">
                <input
                  id="import-confirm-checkbox"
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                <span>
                  Confirm adding {summary.imported} eligible{' '}
                  {summary.imported === 1 ? 'record' : 'records'} to the workspace.
                </span>
              </label>
            </div>

            <div className="modal-footer-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setStep('preview')}
              >
                Back to Preview
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!confirmed || summary.imported === 0}
                onClick={handleSimulatedApply}
              >
                Simulated Apply
              </button>
            </div>
          </div>
        )}

        {step === 'result' && appliedSummary && (
          <div className="workflow-section">
            <div className="result-banner">
              <strong>Simulated Import Complete:</strong> {appliedSummary.imported}{' '}
              {appliedSummary.imported === 1 ? 'record added' : 'records added'} to the
              unified activity feed.
            </div>

            <ImportOutcomeStats summary={appliedSummary} isFinal />

            <div className="modal-table-wrap">
              <table className="outcome-table">
                <thead>
                  <tr>
                    <th scope="col">Row</th>
                    <th scope="col">Event ID</th>
                    <th scope="col">Outcome</th>
                    <th scope="col">Explanation</th>
                  </tr>
                </thead>
                <tbody>
                  {appliedSummary.rows.map((row) => (
                    <tr key={`${row.rowNumber}-${row.id}`}>
                      <td className="mono">{row.rowNumber}</td>
                      <td className="mono">{row.id}</td>
                      <td>
                        <span className={getOutcomeBadgeClass(row.status)}>
                          {getOutcomeLabel(row.status, true)}
                        </span>
                      </td>
                      <td>{row.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <details className="more-details">
              <summary>More details</summary>
              <div className="more-details-body">
                <p>
                  <strong>Reconciliation:</strong> {appliedSummary.imported} Imported +{' '}
                  {appliedSummary.skipped} Skipped = {appliedSummary.totalRows} Total rows
                  processed (Skipped = {appliedSummary.duplicate} Duplicate +{' '}
                  {appliedSummary.conflict} Conflict + {appliedSummary.invalid} Invalid).
                </p>
                <p>
                  Imported records are active across search, filters, sorting, date grouping, and export.
                </p>
              </div>
            </details>

            <div className="modal-footer-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={resetImportState}
              >
                Import Another File
              </button>
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </HybridModal>
  );
}

interface ExportCenterModalProps {
  isOpen: boolean;
  events: readonly AuditEvent[];
  totalCount: number;
  scope?: ExportScope;
  onClose: () => void;
}

export function ExportCenterModal({
  isOpen,
  events,
  totalCount,
  scope = 'filtered',
  onClose,
}: ExportCenterModalProps) {
  const isSelectedScope = scope === 'selected';
  const [format, setFormat] = useState<ExportFormat>('csv');
  const [selectedFields, setSelectedFields] = useState<ExportFieldKey[]>([
    ...DEFAULT_EXPORT_FIELDS,
  ]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setPreviewOpen(false);
      setDownloadStatus(null);
    }
  }, [isOpen]);

  const allowedFields = useMemo(
    () => resolveAllowedExportFields(selectedFields),
    [selectedFields],
  );

  const selectedSet = useMemo(() => new Set(allowedFields), [allowedFields]);

  const sampleOutput = useMemo(() => {
    if (!previewOpen || allowedFields.length === 0) {
      return '';
    }
    if (format === 'csv') {
      return buildCsvExport(events.slice(0, 5), allowedFields);
    }
    return buildJsonExportPreview(events, allowedFields, 5);
  }, [previewOpen, events, allowedFields, format]);

  const handleToggleField = (fieldKey: ExportFieldKey) => {
    setDownloadStatus(null);
    setSelectedFields((prev) =>
      prev.includes(fieldKey)
        ? prev.filter((item) => item !== fieldKey)
        : [...prev, fieldKey],
    );
  };

  const handleDownload = () => {
    if (allowedFields.length === 0) {
      return;
    }
    const now = new Date();
    const filename = buildExportFilename(format, now, scope);
    const content =
      format === 'csv'
        ? buildCsvExport(events, allowedFields)
        : buildJsonExport(events, allowedFields, now);
    const mimeType =
      format === 'csv' ? 'text/csv;charset=utf-8;' : 'application/json;charset=utf-8;';

    const ok = triggerBrowserDownload(content, filename, mimeType);
    if (ok) {
      setDownloadStatus({
        ok: true,
        message: `Generated and downloaded ${filename} (${events.length} ${
          events.length === 1 ? 'record' : 'records'
        }).`,
      });
    } else {
      setDownloadStatus({
        ok: false,
        message: 'Browser download could not be initiated in this environment.',
      });
    }
  };

  return (
    <HybridModal
      isOpen={isOpen}
      titleId="export-center-title"
      title={isSelectedScope ? 'Export Selected Records' : 'Export Center'}
      subtitle={
        isSelectedScope
          ? 'Export only the manually selected audit records'
          : 'Export filtered audit records'
      }
      onClose={onClose}
    >
      <div className="modal-stack">
        <div className="export-summary-bar">
          <div>
            <strong>Records to export:</strong>{' '}
            {isSelectedScope
              ? `${events.length} selected of ${totalCount} (newest first)`
              : `${events.length} of ${totalCount} (filtered, newest first)`}
          </div>
          <div>
            <strong>Format:</strong> {format.toUpperCase()} &middot;{' '}
            <strong>Fields:</strong> {allowedFields.length}
          </div>
        </div>

        {events.length === 0 && (
          <div className="readonly-banner">
            {isSelectedScope
              ? 'No audit records are currently selected.'
              : `No audit events match your current filters. Downloading now will produce an empty ${format.toUpperCase()} template (${
                  format === 'csv' ? 'headers only' : '0 records'
                }).`}
          </div>
        )}

        <div className="export-section">
          <span className="export-section-label">1. Export Format</span>
          <div className="format-toggle-group" role="radiogroup" aria-label="Export format">
            <button
              type="button"
              role="radio"
              aria-checked={format === 'csv'}
              className={`btn btn-secondary${format === 'csv' ? ' active' : ''}`}
              onClick={() => {
                setFormat('csv');
                setDownloadStatus(null);
              }}
            >
              CSV
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={format === 'json'}
              className={`btn btn-secondary${format === 'json' ? ' active' : ''}`}
              onClick={() => {
                setFormat('json');
                setDownloadStatus(null);
              }}
            >
              JSON
            </button>
          </div>
        </div>

        <div className="export-section">
          <div className="export-fields-header">
            <span className="export-section-label">2. Select Allowlisted Fields</span>
            <div className="export-fields-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setSelectedFields(EXPORT_FIELDS.map((item) => item.key));
                  setDownloadStatus(null);
                }}
              >
                Select All
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setSelectedFields([...DEFAULT_EXPORT_FIELDS]);
                  setDownloadStatus(null);
                }}
              >
                Reset Defaults
              </button>
            </div>
          </div>

          <div className="export-fields-grid">
            {EXPORT_FIELDS.map((option) => (
              <label key={option.key} className="export-field-checkbox">
                <input
                  type="checkbox"
                  checked={selectedSet.has(option.key)}
                  onChange={() => handleToggleField(option.key)}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
          {allowedFields.length === 0 && (
            <p className="field-error-text">Select at least one field to enable export.</p>
          )}
        </div>

        <div className="export-preview-toggle-row">
          <button
            type="button"
            className="btn btn-secondary"
            aria-expanded={previewOpen}
            disabled={allowedFields.length === 0}
            onClick={() => setPreviewOpen((prev) => !prev)}
          >
            {previewOpen ? 'Hide Output Preview' : 'Preview Output'}
          </button>
        </div>

        {previewOpen && (
          <div className="export-preview-box">
            <div className="export-preview-meta">
              <span>
                <strong>Format:</strong> {format.toUpperCase()}
              </span>
              <span>
                <strong>Records:</strong> {events.length} (showing first{' '}
                {Math.min(5, events.length)})
              </span>
              <span>
                <strong>Fields:</strong>{' '}
                <span className="mono">{allowedFields.join(', ')}</span>
              </span>
            </div>
            <pre className="export-preview-code">{sampleOutput}</pre>
          </div>
        )}

        <details className="more-details">
          <summary>More details</summary>
          <div className="more-details-body">
            <p>
              <strong>CSV safety:</strong> Uses RFC 4180 quoting and neutralizes values
              starting with <span className="mono">=</span>, <span className="mono">+</span>,{' '}
              <span className="mono">-</span>, or <span className="mono">@</span> to help
              prevent spreadsheet formula injection.
            </p>
            <p>
              <strong>JSON structure:</strong> Uses versioned{' '}
              <span className="mono">schemaVersion: &quot;1.0&quot;</span> with export
              metadata and only the selected allowlisted fields.
            </p>
          </div>
        </details>

        {downloadStatus && (
          <div
            className={downloadStatus.ok ? 'result-banner' : 'status-banner error'}
            role="status"
          >
            {downloadStatus.message}
          </div>
        )}

        <div className="modal-footer-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={allowedFields.length === 0 || (isSelectedScope && events.length === 0)}
            onClick={handleDownload}
          >
            Download {format.toUpperCase()}
          </button>
        </div>
      </div>
    </HybridModal>
  );
}

interface RemoveSelectedModalProps {
  isOpen: boolean;
  selectedEvents: readonly AuditEvent[];
  onClose: () => void;
  onConfirmRemove: () => void;
}

export function RemoveSelectedModal({
  isOpen,
  selectedEvents,
  onClose,
  onConfirmRemove,
}: RemoveSelectedModalProps) {
  const count = selectedEvents.length;
  const previewRows = selectedEvents.slice(0, 5);

  return (
    <HybridModal
      isOpen={isOpen}
      titleId="remove-selected-title"
      title="Remove Selected Records"
      subtitle="Local prototype session update"
      onClose={onClose}
    >
      <div className="modal-stack">
        <div className="confirm-panel">
          <h3>
            Remove {count} {count === 1 ? 'selected record' : 'selected records'} from the
            working view?
          </h3>
          <p className="confirm-disclaimer">
            Audit integrity notice: this action only updates the local in-memory working
            dataset in this prototype session. It does not delete or modify official
            financial records or external audit logs, and you can undo this removal
            during the current session.
          </p>
        </div>

        {previewRows.length > 0 && (
          <div className="modal-table-wrap">
            <table className="outcome-table">
              <thead>
                <tr>
                  <th scope="col">Event ID</th>
                  <th scope="col">User</th>
                  <th scope="col">Action</th>
                  <th scope="col">Record Type</th>
                  <th scope="col">Record ID</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map((event) => (
                  <tr key={event.id}>
                    <td className="mono">{event.id}</td>
                    <td>{event.user}</td>
                    <td>{event.action}</td>
                    <td>{event.recordType}</td>
                    <td className="mono">{event.recordId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {count > previewRows.length && (
          <p className="confirm-disclaimer">
            Plus {count - previewRows.length} additional selected{' '}
            {count - previewRows.length === 1 ? 'record' : 'records'}.
          </p>
        )}

        <div className="modal-footer-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={count === 0}
            onClick={onConfirmRemove}
          >
            Remove {count} {count === 1 ? 'Record' : 'Records'}
          </button>
        </div>
      </div>
    </HybridModal>
  );
}
