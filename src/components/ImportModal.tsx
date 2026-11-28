import React, { useRef, useState } from 'react';
import type {
  AuditEvent,
  ImportPreviewResult,
  ImportResult,
} from '../domain/contracts.ts';
import { formatEnumLabel } from '../domain/normalizer.ts';
import type { OutcomeLogger } from '../domain/outcomeLogger.ts';
import {
  FixtureAuditSourceAdapter,
  type AuditSourceAdapter,
} from '../domain/sourceAdapter.ts';
import {
  applyTemplateImport,
  previewTemplateImport,
} from '../domain/templateImport.ts';
import { SAMPLE_TEMPLATES } from '../fixtures/auditFixtures.ts';
import { downloadTextFile } from '../utils/download.ts';
import { Modal } from './Modal.tsx';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingEventIds: ReadonlySet<string>;
  displayTimezone: string;
  adapter: AuditSourceAdapter;
  logger: OutcomeLogger;
  onEventsImported: (newEvents: AuditEvent[]) => void;
}

interface SelectedFileInfo {
  name: string;
  size: number;
}

const MAX_TEMPLATE_BYTES = 5 * 1024 * 1024;

const SAMPLE_BUTTONS: Array<{
  testId: string;
  label: string;
  format: 'csv' | 'json';
  content: string;
}> = [
  {
    testId: 'sample-mixed-csv',
    label: 'Mixed CSV',
    format: 'csv',
    content: SAMPLE_TEMPLATES.mixedCsv,
  },
  {
    testId: 'sample-valid-json',
    label: 'Valid JSON',
    format: 'json',
    content: SAMPLE_TEMPLATES.validJson,
  },
  {
    testId: 'sample-mixed-json',
    label: 'Mixed JSON',
    format: 'json',
    content: SAMPLE_TEMPLATES.mixedJson,
  },
  {
    testId: 'sample-malformed-json',
    label: 'Malformed JSON',
    format: 'json',
    content: SAMPLE_TEMPLATES.malformedJson,
  },
  {
    testId: 'sample-unsupported-version',
    label: 'Unsupported v2.0',
    format: 'json',
    content: SAMPLE_TEMPLATES.unsupportedVersionJson,
  },
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  onClose,
  existingEventIds,
  displayTimezone,
  adapter,
  logger,
  onEventsImported,
}) => {
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [templateText, setTemplateText] = useState<string>(
    SAMPLE_TEMPLATES.mixedCsv
  );
  const [selectedFile, setSelectedFile] = useState<SelectedFileInfo | null>(
    null
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [applying, setApplying] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const alreadyApplied =
    importResult !== null && importResult.status !== 'failed';

  const resetResults = () => {
    setPreview(null);
    setConfirmed(false);
    setImportResult(null);
  };

  const handleLoadSample = (
    sampleFormat: 'csv' | 'json',
    content: string
  ) => {
    setSelectedFile(null);
    setFileError(null);
    setFormat(sampleFormat);
    setTemplateText(content);
    resetResults();
  };

  const handleSelectedFile = (file: File) => {
    const lowerName = file.name.toLowerCase();
    const isCsv = lowerName.endsWith('.csv');
    const isJson = lowerName.endsWith('.json');

    if (!isCsv && !isJson) {
      setFileError(
        `Unsupported file "${file.name}". Upload a UTF-8 .csv or Schema v1.0 .json file.`
      );
      return;
    }

    if (file.size === 0) {
      setFileError(
        `File "${file.name}" is empty. Select a template containing headers and records.`
      );
      return;
    }

    if (file.size > MAX_TEMPLATE_BYTES) {
      setFileError(
        `File "${file.name}" (${formatFileSize(file.size)}) exceeds the 5 MB template limit.`
      );
      return;
    }

    const detectedFormat: 'csv' | 'json' = isJson ? 'json' : 'csv';
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setFileError(`Could not read "${file.name}" as UTF-8 text.`);
        return;
      }
      setFileError(null);
      setSelectedFile({ name: file.name, size: file.size });
      setFormat(detectedFormat);
      setTemplateText(reader.result);
      resetResults();
    };
    reader.onerror = () => {
      setFileError(`Failed to read "${file.name}". Please try again.`);
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleSelectedFile(file);
    }
    e.target.value = '';
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setFileError(null);
    setTemplateText('');
    resetResults();
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleSelectedFile(file);
    }
  };

  const handlePreview = () => {
    setFileError(null);
    setConfirmed(false);
    setImportResult(null);
    const result = previewTemplateImport({
      content: templateText,
      format,
      existingEventIds,
      displayTimezone,
    });
    setPreview(result);
    logger.record('INFO', 'IMPORT', 'Generated read-only import preview', {
      format,
      isTemplateValid: result.isTemplateValid,
      totalRows: result.totalRows,
      validCount: result.validCount,
      duplicateCount: result.duplicateCount,
      conflictCount: result.conflictCount,
      invalidCount: result.invalidCount,
    });
  };

  const handleApply = async () => {
    if (!preview || !confirmed || alreadyApplied) return;
    setApplying(true);
    const applyAdapter: AuditSourceAdapter = simulateFailure
      ? new FixtureAuditSourceAdapter({
          simulateApplyFailure: {
            errorCode: 'PERMISSION_DENIED',
            errorMessage:
              'Simulated endpoint permission failure: operator lacks write scope.',
          },
        })
      : adapter;

    try {
      const { result, importedEvents } = await applyTemplateImport({
        preview,
        adapter: applyAdapter,
        confirmed,
        logger,
      });
      setImportResult(result);
      if (importedEvents.length > 0) {
        onEventsImported(importedEvents);
      }
    } finally {
      setApplying(false);
    }
  };

  const handleDownloadOutcomeLog = () => {
    if (!importResult) return;
    downloadTextFile(
      `activity-log-${importResult.runId}.json`,
      JSON.stringify(importResult, null, 2),
      'application/json;charset=utf-8'
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Import audit records"
      subtitle="Upload a CSV or Schema v1.0 JSON file, preview validation, and confirm before applying."
      ariaLabel="Import audit records"
      testId="import-drawer"
      closeTestId="close-import-drawer"
    >
      {/* Step 1: Upload / Template Input */}
      <div className="modal-section">
        <span className="modal-section-title">1. Upload or paste template</span>

        <div
          className={`dropzone ${isDragging ? 'is-dragging' : ''}`}
          onDragEnter={handleDragOver}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          data-testid="import-dropzone"
        >
          <svg
            className="dropzone-icon"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <p className="dropzone-title">
            {isDragging
              ? 'Drop template file to load'
              : 'Drag and drop a CSV or JSON file here'}
          </p>
          <p className="dropzone-hint">
            Supports UTF-8 CSV and Schema v1.0 JSON (max 5 MB)
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileInputRef.current?.click()}
            data-testid="choose-file-btn"
          >
            {selectedFile ? 'Replace file' : 'Choose file'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onChange={handleFileInputChange}
            aria-label="Upload template file"
            className="sr-only-input"
            data-testid="import-file-input"
          />
        </div>

        {selectedFile && (
          <div className="file-selected-card" data-testid="selected-file-info">
            <div className="file-selected-meta">
              <span className="file-selected-name">{selectedFile.name}</span>
              <span className="file-selected-size mono">
                {formatFileSize(selectedFile.size)} · {format.toUpperCase()}
              </span>
            </div>
            <div className="file-selected-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Replace
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleRemoveFile}
                data-testid="remove-file-btn"
              >
                Remove
              </button>
            </div>
          </div>
        )}

        {fileError && (
          <div
            className="alert-banner alert-error"
            style={{ marginTop: '10px' }}
            data-testid="import-file-error"
          >
            {fileError}
          </div>
        )}

        <div className="sample-buttons-row">
          <span className="text-muted-sm" style={{ alignSelf: 'center' }}>
            Samples:
          </span>
          {SAMPLE_BUTTONS.map((btn) => (
            <button
              key={btn.testId}
              type="button"
              className="btn btn-secondary btn-sm"
              data-testid={btn.testId}
              onClick={() => handleLoadSample(btn.format, btn.content)}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="import-format-bar">
          <div className="row-gap-sm" style={{ gap: '14px' }}>
            <label className="checkbox-item">
              <input
                type="radio"
                name="import-format"
                checked={format === 'csv'}
                onChange={() => setFormat('csv')}
              />
              <span>CSV (UTF-8)</span>
            </label>
            <label className="checkbox-item">
              <input
                type="radio"
                name="import-format"
                checked={format === 'json'}
                onChange={() => setFormat('json')}
              />
              <span>JSON (v1.0)</span>
            </label>
          </div>
        </div>

        <textarea
          className="textarea-control mono"
          rows={5}
          value={templateText}
          onChange={(e) => {
            setSelectedFile(null);
            setFileError(null);
            setTemplateText(e.target.value);
            resetResults();
          }}
          placeholder="Paste CSV or JSON template content here, or drop a file above..."
          aria-label="Template content"
          style={{ fontSize: '11.5px' }}
        />

        <div className="row-end" style={{ marginTop: '10px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handlePreview}
            disabled={templateText.trim().length === 0}
            data-testid="run-preview-btn"
          >
            Preview &amp; validate
          </button>
        </div>
      </div>

      {/* Step 2: Read-Only Preview */}
      {preview && (
        <div className="modal-section" data-testid="import-preview-panel">
          <span className="modal-section-title">
            2. Review validation preview (no changes applied yet)
          </span>

          {!preview.isTemplateValid ? (
            <div
              className="alert-banner alert-error"
              data-testid="template-level-errors"
            >
              <strong>Template rejected:</strong>
              <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                {preview.templateErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          ) : (
            <>
              <div className="summary-pills">
                <span className="badge" data-testid="preview-total">
                  Total: {preview.totalRows}
                </span>
                <span className="badge badge-valid" data-testid="preview-valid">
                  Valid: {preview.validCount}
                </span>
                <span
                  className="badge badge-duplicate"
                  data-testid="preview-duplicate"
                >
                  Duplicate: {preview.duplicateCount}
                </span>
                <span
                  className="badge badge-conflict"
                  data-testid="preview-conflict"
                >
                  Conflict (Skip): {preview.conflictCount}
                </span>
                <span
                  className="badge badge-invalid"
                  data-testid="preview-invalid"
                >
                  Invalid: {preview.invalidCount}
                </span>
              </div>

              <div className="table-container scroll-table-box">
                <table className="audit-table" data-testid="preview-table">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Event ID</th>
                      <th>Status</th>
                      <th>Action</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr key={row.rowNumber} data-testid="preview-row">
                        <td className="mono">{row.rowNumber}</td>
                        <td className="mono cell-nowrap">
                          {row.eventId ?? '—'}
                        </td>
                        <td>
                          <span className={`badge badge-${row.status}`}>
                            {formatEnumLabel(row.status)}
                          </span>
                        </td>
                        <td className="mono">{row.proposedAction}</td>
                        <td>
                          {row.errors.length === 0
                            ? `${row.entityType ? formatEnumLabel(row.entityType) : ''} ${row.entityId ?? ''} (${row.action ? formatEnumLabel(row.action) : ''})`
                            : row.errors.join(' ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Step 3: Confirmation & Simulated Apply */}
              <div className="confirm-apply-box">
                <label className="checkbox-item">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    data-testid="confirm-apply-checkbox"
                  />
                  <span>
                    I confirm adding {preview.validCount} valid record(s) via
                    simulated apply; duplicates and conflicts will be skipped.
                  </span>
                </label>

                <label className="checkbox-item text-muted-sm">
                  <input
                    type="checkbox"
                    checked={simulateFailure}
                    onChange={(e) => setSimulateFailure(e.target.checked)}
                    data-testid="simulate-failure-checkbox"
                  />
                  <span>
                    Simulate endpoint/permission failure (recovery check)
                  </span>
                </label>

                <div className="row-end">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!confirmed || applying || alreadyApplied}
                    onClick={handleApply}
                    data-testid="apply-import-btn"
                  >
                    {applying
                      ? 'Applying…'
                      : alreadyApplied
                        ? 'Applied'
                        : `Apply valid records (${preview.validCount})`}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Step 4: Import Result & Activity Log */}
      {importResult && (
        <div className="modal-section" data-testid="import-result-panel">
          <div className="row-between">
            <span className="modal-section-title" style={{ marginBottom: 0 }}>
              3. Import result &amp; activity log
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleDownloadOutcomeLog}
              data-testid="download-outcome-log-btn"
            >
              Download activity log JSON
            </button>
          </div>

          {importResult.diagnosticMessage && (
            <div
              className="alert-banner alert-error"
              style={{ marginTop: '10px' }}
              data-testid="apply-failure-diagnostic"
            >
              <strong>Apply halted:</strong> {importResult.diagnosticMessage}
              <div className="text-muted-sm" style={{ marginTop: '4px' }}>
                Preview details remain intact above; no partial writes were
                committed.
              </div>
            </div>
          )}

          <div className="summary-pills" style={{ marginTop: '10px' }}>
            <span
              className={`badge ${
                importResult.status === 'failed'
                  ? 'badge-failed'
                  : 'badge-imported'
              }`}
              data-testid="result-status"
            >
              Status: {importResult.status}
            </span>
            <span className="badge badge-imported" data-testid="result-imported">
              Imported: {importResult.totals.imported}
            </span>
            <span className="badge badge-skipped" data-testid="result-skipped">
              Skipped: {importResult.totals.skipped}
            </span>
            <span
              className="badge badge-duplicate"
              data-testid="result-duplicate"
            >
              Duplicate: {importResult.totals.duplicate}
            </span>
            <span className="badge badge-conflict" data-testid="result-conflict">
              Conflict: {importResult.totals.conflict}
            </span>
            <span className="badge badge-invalid" data-testid="result-invalid">
              Invalid: {importResult.totals.invalid}
            </span>
          </div>

          <div className="table-container scroll-table-box">
            <table className="audit-table" data-testid="outcome-log-table">
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Event ID</th>
                  <th>Outcome</th>
                  <th>Explanation</th>
                </tr>
              </thead>
              <tbody>
                {importResult.outcomes.map((o) => (
                  <tr key={o.rowNumber}>
                    <td className="mono">{o.rowNumber}</td>
                    <td className="mono cell-nowrap">{o.eventId ?? '—'}</td>
                    <td>
                      <span className={`badge badge-${o.status}`}>
                        {formatEnumLabel(o.status)}
                      </span>
                    </td>
                    <td>
                      {o.message}
                      {o.conflictReference ? ` (${o.conflictReference})` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
};
