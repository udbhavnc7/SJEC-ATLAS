/**
 * Persistence helper for guided tour progress.
 *
 * Only the active stop index is stored, and only when `localStorage` is
 * available. Tour definitions themselves always come from the canonical data
 * layer, so a stale cache can never resurrect a deleted or renamed tour.
 */

export interface TourProgressStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const TOUR_PROGRESS_STORAGE_KEY = 'atlas-tour-progress';
export const TOUR_PROGRESS_STORAGE_VERSION = 1;

export interface StoredTourProgress {
  version: number;
  tourId: string;
  stopIndex: number;
  updatedAt: string;
}

function isStoredProgress(value: unknown): value is StoredTourProgress {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    candidate.version === TOUR_PROGRESS_STORAGE_VERSION &&
    typeof candidate.tourId === 'string' &&
    candidate.tourId.trim().length > 0 &&
    typeof candidate.stopIndex === 'number' &&
    Number.isInteger(candidate.stopIndex) &&
    candidate.stopIndex >= 0 &&
    typeof candidate.updatedAt === 'string'
  );
}

function getStorage(storage?: TourProgressStorageLike): TourProgressStorageLike | null {
  if (storage) return storage;
  if (typeof window === 'undefined' || !window.localStorage) return null;
  return window.localStorage;
}

export function loadTourProgress(
  tourId: string,
  storage?: TourProgressStorageLike
): number | null {
  const resolved = getStorage(storage);
  if (!resolved) return null;

  try {
    const raw = resolved.getItem(TOUR_PROGRESS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;

    const match = parsed.find(
      (entry): entry is StoredTourProgress =>
        isStoredProgress(entry) && entry.tourId === tourId
    );
    return match ? match.stopIndex : null;
  } catch {
    return null;
  }
}

export function saveTourProgress(
  tourId: string,
  stopIndex: number,
  storage?: TourProgressStorageLike,
  now: () => string = () => new Date().toISOString()
): void {
  if (!Number.isInteger(stopIndex) || stopIndex < 0) return;
  const resolved = getStorage(storage);
  if (!resolved) return;

  try {
    const existing = loadAllTourProgress(resolved);
    const filtered = existing.filter((entry) => entry.tourId !== tourId);
    filtered.push({
      version: TOUR_PROGRESS_STORAGE_VERSION,
      tourId,
      stopIndex,
      updatedAt: now(),
    });
    resolved.setItem(TOUR_PROGRESS_STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // Storage failures are non-fatal: the tour still runs in memory.
  }
}

export function clearTourProgress(
  tourId: string,
  storage?: TourProgressStorageLike
): void {
  const resolved = getStorage(storage);
  if (!resolved) return;

  try {
    const remaining = loadAllTourProgress(resolved).filter(
      (entry) => entry.tourId !== tourId
    );
    if (remaining.length === 0) {
      resolved.removeItem(TOUR_PROGRESS_STORAGE_KEY);
    } else {
      resolved.setItem(TOUR_PROGRESS_STORAGE_KEY, JSON.stringify(remaining));
    }
  } catch {
    // Ignore — the next save will overwrite any corrupt entry.
  }
}

export function loadAllTourProgress(
  storage?: TourProgressStorageLike
): StoredTourProgress[] {
  const resolved = getStorage(storage);
  if (!resolved) return [];

  try {
    const raw = resolved.getItem(TOUR_PROGRESS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isStoredProgress);
  } catch {
    return [];
  }
}
