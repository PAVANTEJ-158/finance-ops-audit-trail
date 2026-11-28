import {
  ALLOWED_EXPORT_FIELDS,
  type AuditEvent,
  type ExportableField,
  type ExportOutput,
  type ExportRequest,
} from './contracts.ts';

const ALLOWED_FIELD_SET = new Set<string>(ALLOWED_EXPORT_FIELDS);

/**
 * Validates and deduplicates requested export fields against the explicit allowlist.
 * Never uses a denylist so newly added source fields cannot leak accidentally.
 */
export function resolveAllowlistedFields(
  requestedFields: readonly string[]
): ExportableField[] {
  const seen = new Set<ExportableField>();
  const resolved: ExportableField[] = [];

  for (const field of requestedFields) {
    if (ALLOWED_FIELD_SET.has(field)) {
      const typed = field as ExportableField;
      if (!seen.has(typed)) {
        seen.add(typed);
        resolved.push(typed);
      }
    }
  }

  return resolved;
}

/**
 * RFC 4180-compliant CSV cell escaping with spreadsheet formula neutralization.
 */
export function escapeCsvCell(value: string): string {
  // Stops Excel and Sheets from treating cell values as formulas
  const safeValue = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (
    safeValue.includes('"') ||
    safeValue.includes(',') ||
    safeValue.includes('\n') ||
    safeValue.includes('\r')
  ) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }
  return safeValue;
}

export function buildAuditExport(
  filteredEvents: readonly AuditEvent[],
  request: ExportRequest
): ExportOutput {
  const headers = resolveAllowlistedFields(request.selectedFields);
  if (headers.length === 0) {
    throw new Error('At least one allowlisted field must be selected for export.');
  }

  const timestampSlug = new Date()
    .toISOString()
    .replace(/[:.]/g, '-')
    .slice(0, 19);

  if (request.format === 'csv') {
    const lines: string[] = [];
    lines.push(headers.map((h) => escapeCsvCell(h)).join(','));

    for (const event of filteredEvents) {
      const cells = headers.map((field) => {
        // Every ExportableField is a direct property key on AuditEvent
        const val = event[field];
        const str = Array.isArray(val) ? val.join('; ') : val;
        return escapeCsvCell(str);
      });
      lines.push(cells.join(','));
    }

    return {
      format: 'csv',
      filename: `audit-trail-export-${timestampSlug}.csv`,
      mimeType: 'text/csv;charset=utf-8',
      headers,
      rowCount: filteredEvents.length,
      content: lines.join('\r\n'),
    };
  }

  const records = filteredEvents.map((event) => {
    const projected: Record<string, unknown> = {};
    for (const field of headers) {
      projected[field] = event[field];
    }
    return projected;
  });

  return {
    format: 'json',
    filename: `audit-trail-export-${timestampSlug}.json`,
    mimeType: 'application/json;charset=utf-8',
    headers,
    rowCount: filteredEvents.length,
    content: JSON.stringify(
      {
        schemaVersion: '1.0',
        rowCount: filteredEvents.length,
        fields: headers,
        records,
      },
      null,
      2
    ),
  };
}
