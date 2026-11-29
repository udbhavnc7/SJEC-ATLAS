import type {
  CorrectionEntityType,
  CorrectionIssueType,
  CorrectionReport,
  CorrectionReportInput,
  CorrectionReportStatus,
  CorrectionReportValidationResult,
} from '../types/reports';

export const CORRECTION_REPORTS_STORAGE_KEY = 'atlas-correction-reports';
export const MAX_CORRECTION_NOTE_LENGTH = 500;
export const MAX_CORRECTION_CONTACT_LENGTH = 120;
export const MAX_CORRECTION_URL_LENGTH = 500;
export const MAX_REPORTS_PER_WINDOW = 10;
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const DUPLICATE_WINDOW_MS = 5 * 60 * 1000;

const ENTITY_TYPES: ReadonlySet<string> = new Set<CorrectionEntityType>([
  'place',
  'building',
  'floor',
  'room',
  'department',
  'staff',
  'route_edge',
]);

const ISSUE_TYPES: ReadonlySet<string> = new Set<CorrectionIssueType>([
  'wrong_price',
  'wrong_hours',
  'room_moved',
  'closed_path',
  'contact_outdated',
  'wrong_location',
  'other',
]);

export interface CorrectionStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryCorrectionStorage implements CorrectionStorage {
  private store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }
}

const memoryFallback = new MemoryCorrectionStorage();

function getDefaultStorage(): CorrectionStorage {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Access to localStorage can throw in privacy modes — use memory instead.
  }
  return memoryFallback;
}

export class CorrectionReportValidationError extends Error {
  readonly errors: string[];

  constructor(errors: string[]) {
    super(`Invalid correction report: ${errors.join('; ')}`);
    this.name = 'CorrectionReportValidationError';
    this.errors = errors;
  }
}

export class CorrectionRateLimitError extends Error {
  constructor() {
    super('Too many correction reports submitted recently. Please try again later.');
    this.name = 'CorrectionRateLimitError';
  }
}

export function validateCorrectionReportInput(
  input: CorrectionReportInput
): CorrectionReportValidationResult {
  const errors: string[] = [];

  const entityType = String(input.entityType ?? '').trim() as CorrectionEntityType;
  const entityId = String(input.entityId ?? '').trim();
  const issueType = String(input.issueType ?? '').trim() as CorrectionIssueType;
  const note = String(input.note ?? '').trim();
  const reporterContact = input.reporterContact?.trim() || undefined;
  const pageUrl = input.pageUrl?.trim() || undefined;

  if (!ENTITY_TYPES.has(entityType)) {
    errors.push('Unknown entity type.');
  }
  if (!entityId) {
    errors.push('Entity id is required.');
  }
  if (!ISSUE_TYPES.has(issueType)) {
    errors.push('Unknown issue type.');
  }
  if (note.length > MAX_CORRECTION_NOTE_LENGTH) {
    errors.push(`Note must be ${MAX_CORRECTION_NOTE_LENGTH} characters or fewer.`);
  }
  if (reporterContact && reporterContact.length > MAX_CORRECTION_CONTACT_LENGTH) {
    errors.push(`Contact must be ${MAX_CORRECTION_CONTACT_LENGTH} characters or fewer.`);
  }
  if (pageUrl && pageUrl.length > MAX_CORRECTION_URL_LENGTH) {
    errors.push(`Page URL must be ${MAX_CORRECTION_URL_LENGTH} characters or fewer.`);
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    errors: [],
    value: { entityType, entityId, issueType, note, reporterContact, pageUrl },
  };
}

function defaultIdFactory(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `report-${crypto.randomUUID()}`;
    }
  } catch {
    // Fall through to timestamp-based id.
  }
  return `report-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function parseStoredReports(raw: string | null): CorrectionReport[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is CorrectionReport =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof entry.id === 'string' &&
        typeof entry.entityId === 'string' &&
        (entry.status === 'pending' ||
          entry.status === 'approved' ||
          entry.status === 'rejected')
    );
  } catch {
    return [];
  }
}

export interface SubmitCorrectionResult {
  report: CorrectionReport;
  /** True when an identical pending report already existed. */
  duplicate: boolean;
}

/**
 * Local moderation queue. This is the ONLY place user corrections are written;
 * canonical data modules are never touched.
 */
export class CorrectionReportStore {
  private readonly storage: CorrectionStorage;
  private readonly now: () => number;
  private readonly idFactory: () => string;

  constructor(
    storage: CorrectionStorage = getDefaultStorage(),
    now: () => number = () => Date.now(),
    idFactory: () => string = defaultIdFactory
  ) {
    this.storage = storage;
    this.now = now;
    this.idFactory = idFactory;
  }

  getAll(): CorrectionReport[] {
    return parseStoredReports(this.storage.getItem(CORRECTION_REPORTS_STORAGE_KEY));
  }

  getPending(): CorrectionReport[] {
    return this.getAll().filter((report) => report.status === 'pending');
  }

  countRecent(windowMs: number = RATE_LIMIT_WINDOW_MS): number {
    const cutoff = this.now() - windowMs;
    return this.getAll().filter((report) => {
      const createdAt = Date.parse(report.createdAt);
      return Number.isFinite(createdAt) && createdAt >= cutoff;
    }).length;
  }

  submit(input: CorrectionReportInput): SubmitCorrectionResult {
    const validation = validateCorrectionReportInput(input);
    if (!validation.ok || !validation.value) {
      throw new CorrectionReportValidationError(validation.errors);
    }

    const existing = this.getAll();
    const nowMs = this.now();

    const recentCount = existing.filter((report) => {
      const createdAt = Date.parse(report.createdAt);
      return Number.isFinite(createdAt) && createdAt >= nowMs - RATE_LIMIT_WINDOW_MS;
    }).length;

    if (recentCount >= MAX_REPORTS_PER_WINDOW) {
      throw new CorrectionRateLimitError();
    }

    const duplicate = existing.find((report) => {
      if (report.status !== 'pending') return false;
      if (
        report.entityType !== validation.value!.entityType ||
        report.entityId !== validation.value!.entityId ||
        report.issueType !== validation.value!.issueType
      ) {
        return false;
      }
      const createdAt = Date.parse(report.createdAt);
      return Number.isFinite(createdAt) && createdAt >= nowMs - DUPLICATE_WINDOW_MS;
    });

    if (duplicate) {
      return { report: duplicate, duplicate: true };
    }

    const timestamp = new Date(nowMs).toISOString();
    const report: CorrectionReport = {
      id: this.idFactory(),
      entityType: validation.value.entityType,
      entityId: validation.value.entityId,
      issueType: validation.value.issueType,
      note: validation.value.note,
      reporterContact: validation.value.reporterContact,
      pageUrl: validation.value.pageUrl,
      status: 'pending',
      createdAt: timestamp,
      updatedAt: timestamp,
      source: 'user_report',
    };

    this.write([...existing, report]);
    return { report, duplicate: false };
  }

  updateStatus(
    id: string,
    status: CorrectionReportStatus,
    meta: { reviewedBy?: string; reviewNote?: string } = {}
  ): CorrectionReport | null {
    const reports = this.getAll();
    const index = reports.findIndex((report) => report.id === id);
    if (index === -1) return null;

    const nowIso = new Date(this.now()).toISOString();
    const updated: CorrectionReport = {
      ...reports[index],
      status,
      updatedAt: nowIso,
      ...(status === 'pending'
        ? {}
        : { reviewedAt: nowIso, reviewedBy: meta.reviewedBy, reviewNote: meta.reviewNote }),
    };

    const next = [...reports];
    next[index] = updated;
    this.write(next);
    return updated;
  }

  clear(): void {
    this.storage.removeItem(CORRECTION_REPORTS_STORAGE_KEY);
  }

  private write(reports: CorrectionReport[]): void {
    this.storage.setItem(CORRECTION_REPORTS_STORAGE_KEY, JSON.stringify(reports));
  }
}

export const correctionReports = new CorrectionReportStore();
