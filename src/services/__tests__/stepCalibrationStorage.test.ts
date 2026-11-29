import { describe, expect, it } from 'vitest';
import {
  STEP_CALIBRATION_STORAGE_KEY,
  clearStepCalibration,
  effectiveStepLength,
  loadStepCalibration,
  saveStepCalibration,
} from '../stepCalibrationStorage';
import type { StepCalibrationStorageLike } from '../stepCalibrationStorage';

class FakeStorage {
  private data = new Map<string, string>();
  getItem(key: string) {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

describe('Phase 5.4 — step calibration storage', () => {
  it('round-trips a calibration', () => {
    const storage = new FakeStorage();
    saveStepCalibration({ stepLengthMeters: 0.68, sensitivity: 1.2 }, storage, () => '2026-11-29T00:00:00.000Z');
    const loaded = loadStepCalibration(storage);
    expect(loaded?.stepLengthMeters).toBe(0.68);
    expect(loaded?.sensitivity).toBe(1.2);
    expect(loaded?.updatedAt).toBe('2026-11-29T00:00:00.000Z');
  });

  it('rejects out-of-range calibrations', () => {
    const storage = new FakeStorage();
    saveStepCalibration({ stepLengthMeters: 0, sensitivity: 1 }, storage);
    saveStepCalibration({ stepLengthMeters: 0.7, sensitivity: 0 }, storage);
    saveStepCalibration({ stepLengthMeters: 5, sensitivity: 1 }, storage);
    expect(loadStepCalibration(storage)).toBeNull();
  });

  it('ignores corrupt payloads', () => {
    const storage = new FakeStorage();
    storage.setItem(STEP_CALIBRATION_STORAGE_KEY, '{bad');
    expect(loadStepCalibration(storage)).toBeNull();
  });

  it('clears stored calibration', () => {
    const storage = new FakeStorage();
    saveStepCalibration({ stepLengthMeters: 0.7, sensitivity: 1 }, storage);
    clearStepCalibration(storage);
    expect(loadStepCalibration(storage)).toBeNull();
  });

  it('falls back to the default step length', () => {
    expect(effectiveStepLength(null)).toBe(0.72);
    const storage = new FakeStorage();
    saveStepCalibration({ stepLengthMeters: 0.65, sensitivity: 1 }, storage);
    expect(effectiveStepLength(loadStepCalibration(storage))).toBe(0.65);
  });

  it('does not throw when storage rejects writes', () => {
    const throwing: StepCalibrationStorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota exceeded');
      },
      removeItem: () => undefined,
    };
    expect(() =>
      saveStepCalibration({ stepLengthMeters: 0.7, sensitivity: 1 }, throwing)
    ).not.toThrow();
    expect(loadStepCalibration(throwing)).toBeNull();
  });
});
