import { describe, expect, it } from 'vitest';
import {
  CORRECTION_REPORTS_STORAGE_KEY,
  CorrectionRateLimitError,
  CorrectionReportStore,
  CorrectionReportValidationError,
  MAX_CORRECTION_NOTE_LENGTH,
  MAX_REPORTS_PER_WINDOW,
  MemoryCorrectionStorage,
  validateCorrectionReportInput,
} from '../correctionReports';
import { places } from '../../data/places';

function createStore(startMs = 1_700_000_000_000) {
  let now = startMs;
  const storage = new MemoryCorrectionStorage();
  const store = new CorrectionReportStore(storage, () => now, () => `report-test-${now}`);
  return {
    store,
    storage,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('Phase 6A — correction report validation', () => {
  it('accepts a valid report and trims free text', () => {
    const result = validateCorrectionReportInput({
      entityType: 'place',
      entityId: 'plc-lassi-cafe',
      issueType: 'wrong_price',
      note: '  Lassi is ₹30 now  ',
    });

    expect(result.ok).toBe(true);
    expect(result.value?.note).toBe('Lassi is ₹30 now');
    expect(result.value?.entityId).toBe('plc-lassi-cafe');
  });

  it('rejects unknown entity/issue types and empty ids', () => {
    const result = validateCorrectionReportInput({
      entityType: 'spaceship' as never,
      entityId: '   ',
      issueType: 'aliens' as never,
    });

    expect(result.ok).toBe(false);
    expect(result.errors.length).toBe(3);
  });

  it('caps the note length', () => {
    const result = validateCorrectionReportInput({
      entityType: 'room',
      entityId: 'rm-ab3-3502',
      issueType: 'room_moved',
      note: 'x'.repeat(MAX_CORRECTION_NOTE_LENGTH + 1),
    });

    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => /characters or fewer/.test(error))).toBe(true);
  });
});

describe('Phase 6A — correction moderation queue', () => {
  it('stores reports as pending without touching canonical data', () => {
    const { store } = createStore();
    const placesBefore = JSON.stringify(places);

    const { report, duplicate } = store.submit({
      entityType: 'place',
      entityId: 'plc-lassi-cafe',
      issueType: 'wrong_price',
      note: 'Price changed to ₹30.',
      pageUrl: '/place/plc-lassi-cafe',
    });

    expect(duplicate).toBe(false);
    expect(report.status).toBe('pending');
    expect(report.source).toBe('user_report');
    expect(report.createdAt).toBe(new Date(1_700_000_000_000).toISOString());
    expect(store.getPending()).toHaveLength(1);

    // Safety invariant: the canonical place record is byte-for-byte unchanged.
    expect(JSON.stringify(places)).toBe(placesBefore);
  });

  it('deduplicates an identical pending report inside the window', () => {
    const { store } = createStore();
    const input = {
      entityType: 'place' as const,
      entityId: 'plc-canteen',
      issueType: 'wrong_hours' as const,
      note: 'Closes at 5pm.',
    };

    const first = store.submit(input);
    const second = store.submit(input);

    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(second.report.id).toBe(first.report.id);
    expect(store.getAll()).toHaveLength(1);
  });

  it('allows the same issue again after the duplicate window', () => {
    const { store, advance } = createStore();
    const input = {
      entityType: 'place' as const,
      entityId: 'plc-canteen',
      issueType: 'wrong_hours' as const,
    };

    store.submit(input);
    advance(6 * 60 * 1000);
    const second = store.submit(input);

    expect(second.duplicate).toBe(false);
    expect(store.getAll()).toHaveLength(2);
  });

  it('rate-limits bursts of distinct reports', () => {
    const { store } = createStore();

    for (let index = 0; index < MAX_REPORTS_PER_WINDOW; index += 1) {
      store.submit({
        entityType: 'place',
        entityId: `place-${index}`,
        issueType: 'other',
      });
    }

    expect(() =>
      store.submit({ entityType: 'place', entityId: 'one-too-many', issueType: 'other' })
    ).toThrow(CorrectionRateLimitError);
  });

  it('rejects invalid reports through the store', () => {
    const { store } = createStore();

    expect(() =>
      store.submit({ entityType: 'place', entityId: '', issueType: 'other' })
    ).toThrow(CorrectionReportValidationError);
  });

  it('records moderation decisions with reviewer metadata', () => {
    const { store, advance } = createStore();
    const { report } = store.submit({
      entityType: 'staff',
      entityId: 'staff-sample-hod-cse',
      issueType: 'contact_outdated',
    });

    advance(60_000);
    const updated = store.updateStatus(report.id, 'approved', {
      reviewedBy: 'campus_admin',
      reviewNote: 'Verified with department office.',
    });

    expect(updated?.status).toBe('approved');
    expect(updated?.reviewedBy).toBe('campus_admin');
    expect(updated?.reviewedAt).toBe(new Date(1_700_000_060_000).toISOString());
    expect(store.getPending()).toHaveLength(0);
  });

  it('recovers cleanly from corrupted storage', () => {
    const storage = new MemoryCorrectionStorage();
    storage.setItem(CORRECTION_REPORTS_STORAGE_KEY, '{not-json');
    const store = new CorrectionReportStore(storage);

    expect(store.getAll()).toEqual([]);
  });

  it('clears the moderation queue', () => {
    const { store, storage } = createStore();
    store.submit({ entityType: 'building', entityId: 'bld-ab3', issueType: 'wrong_location' });

    store.clear();

    expect(store.getAll()).toEqual([]);
    expect(storage.getItem(CORRECTION_REPORTS_STORAGE_KEY)).toBeNull();
  });
});
