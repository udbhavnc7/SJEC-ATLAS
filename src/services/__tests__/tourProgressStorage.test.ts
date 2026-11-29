import { describe, expect, it } from 'vitest';
import {
  TOUR_PROGRESS_STORAGE_KEY,
  clearTourProgress,
  loadAllTourProgress,
  loadTourProgress,
  saveTourProgress,
} from '../tourProgressStorage';

class FakeStorage {
  private data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

describe('Phase 6A.3 — tour progress storage', () => {
  it('round-trips a saved stop index', () => {
    const storage = new FakeStorage();

    saveTourProgress('tour-a', 2, storage, () => '2026-11-29T00:00:00.000Z');
    expect(loadTourProgress('tour-a', storage)).toBe(2);
    expect(loadTourProgress('tour-b', storage)).toBeNull();
  });

  it('isolates progress per tour', () => {
    const storage = new FakeStorage();

    saveTourProgress('tour-a', 1, storage);
    saveTourProgress('tour-b', 3, storage);

    expect(loadTourProgress('tour-a', storage)).toBe(1);
    expect(loadTourProgress('tour-b', storage)).toBe(3);
    expect(loadAllTourProgress(storage)).toHaveLength(2);
  });

  it('overwrites the saved index on a later save', () => {
    const storage = new FakeStorage();

    saveTourProgress('tour-a', 1, storage);
    saveTourProgress('tour-a', 4, storage);

    expect(loadTourProgress('tour-a', storage)).toBe(4);
    expect(loadAllTourProgress(storage)).toHaveLength(1);
  });

  it('clears progress for one tour without affecting others', () => {
    const storage = new FakeStorage();

    saveTourProgress('tour-a', 1, storage);
    saveTourProgress('tour-b', 2, storage);
    clearTourProgress('tour-a', storage);

    expect(loadTourProgress('tour-a', storage)).toBeNull();
    expect(loadTourProgress('tour-b', storage)).toBe(2);
  });

  it('ignores corrupt payloads instead of crashing', () => {
    const storage = new FakeStorage();
    storage.setItem(TOUR_PROGRESS_STORAGE_KEY, '{not-json');

    expect(loadAllTourProgress(storage)).toEqual([]);
    expect(loadTourProgress('tour-a', storage)).toBeNull();
  });

  it('ignores malformed entries but keeps valid ones', () => {
    const storage = new FakeStorage();
    storage.setItem(
      TOUR_PROGRESS_STORAGE_KEY,
      JSON.stringify([
        { version: 1, tourId: 'tour-a', stopIndex: 2, updatedAt: '2026-11-29T00:00:00.000Z' },
        { version: 999, tourId: 'tour-b', stopIndex: 1, updatedAt: '2026-11-29T00:00:00.000Z' },
        { version: 1, tourId: 'tour-c', stopIndex: 'oops', updatedAt: '2026-11-29T00:00:00.000Z' },
      ])
    );

    expect(loadTourProgress('tour-a', storage)).toBe(2);
    expect(loadTourProgress('tour-b', storage)).toBeNull();
    expect(loadAllTourProgress(storage)).toHaveLength(1);
  });

  it('rejects negative stop indices', () => {
    const storage = new FakeStorage();

    saveTourProgress('tour-a', -1, storage);
    expect(loadTourProgress('tour-a', storage)).toBeNull();
  });

  it('returns null when storage is unavailable', () => {
    expect(loadTourProgress('tour-a')).toBeNull();
    expect(() => saveTourProgress('tour-a', 1)).not.toThrow();
  });
});
