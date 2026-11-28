import type { AuditEvent, SourceAuditRecord } from './contracts.ts';
import { generateSyntheticSourceRecords } from '../fixtures/auditFixtures.ts';

export interface ApplyWriteResponse {
  ok: boolean;
  appliedIds: string[];
  errorCode?: 'PERMISSION_DENIED' | 'ENDPOINT_UNAVAILABLE' | 'BAD_REQUEST';
  errorMessage?: string;
}

export interface AuditSourceAdapter {
  readonly adapterName: string;
  fetchAuditRecords(): Promise<SourceAuditRecord[]>;
  applyConfirmedEvents(events: AuditEvent[]): Promise<ApplyWriteResponse>;
}

export interface FixtureAdapterOptions {
  recordCount?: number;
  simulateFetchError?: string | null;
  simulateApplyFailure?: {
    errorCode: 'PERMISSION_DENIED' | 'ENDPOINT_UNAVAILABLE';
    errorMessage: string;
  } | null;
}

/**
 * Default synthetic fixture adapter.
 * Replaceable boundary for an approved Finance Ops API without requiring production credentials.
 */
export class FixtureAuditSourceAdapter implements AuditSourceAdapter {
  readonly adapterName = 'synthetic-finance-ops-fixture';
  private readonly recordCount: number;
  private readonly simulateFetchError: string | null;
  private readonly simulateApplyFailure: FixtureAdapterOptions['simulateApplyFailure'];

  constructor(options: FixtureAdapterOptions = {}) {
    this.recordCount = options.recordCount ?? 1000;
    this.simulateFetchError = options.simulateFetchError ?? null;
    this.simulateApplyFailure = options.simulateApplyFailure ?? null;
  }

  async fetchAuditRecords(): Promise<SourceAuditRecord[]> {
    if (this.simulateFetchError) {
      throw new Error(this.simulateFetchError);
    }
    return generateSyntheticSourceRecords(this.recordCount);
  }

  async applyConfirmedEvents(events: AuditEvent[]): Promise<ApplyWriteResponse> {
    if (this.simulateApplyFailure) {
      return {
        ok: false,
        appliedIds: [],
        errorCode: this.simulateApplyFailure.errorCode,
        errorMessage: this.simulateApplyFailure.errorMessage,
      };
    }

    // Dry-run / simulated apply handler: returns deterministic success for confirmed valid events
    return {
      ok: true,
      appliedIds: events.map((e) => e.eventId),
    };
  }
}
