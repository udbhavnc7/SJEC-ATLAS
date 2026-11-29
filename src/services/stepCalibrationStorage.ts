/**
 * Persistence helper for the step-estimator calibration.
 *
 * Stores only the calibrated step length and sensitivity — never location
 * history — so the app stays honest about what it remembers.
 */

export interface StepCalibrationStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STEP_CALIBRATION_STORAGE_KEY = 'atlas-step-calibration';
export const STEP_CALIBRATION_STORAGE_VERSION = 1;

export interface StoredStepCalibration {
  version: number;
  stepLengthMeters: number;
  sensitivity: number;
  updatedAt: string;
}

export const DEFAULT_STEP_LENGTH_METERS = 0.72;
export const DEFAULT_STEP_SENSITIVITY = 1;

function isCalibration(value: unknown): value is StoredStepCalibration {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    candidate.version === STEP_CALIBRATION_STORAGE_VERSION &&
    typeof candidate.stepLengthMeters === 'number' &&
    Number.isFinite(candidate.stepLengthMeters) &&
    candidate.stepLengthMeters > 0 &&
    candidate.stepLengthMeters < 2 &&
    typeof candidate.sensitivity === 'number' &&
    Number.isFinite(candidate.sensitivity) &&
    candidate.sensitivity > 0 &&
    candidate.sensitivity <= 3 &&
    typeof candidate.updatedAt === 'string'
  );
}

function getStorage(storage?: StepCalibrationStorageLike): StepCalibrationStorageLike | null {
  if (storage) return storage;
  if (typeof window === 'undefined' || !window.localStorage) return null;
  return window.localStorage;
}

export function loadStepCalibration(
  storage?: StepCalibrationStorageLike
): StoredStepCalibration | null {
  const resolved = getStorage(storage);
  if (!resolved) return null;

  try {
    const raw = resolved.getItem(STEP_CALIBRATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isCalibration(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStepCalibration(
  calibration: { stepLengthMeters: number; sensitivity: number },
  storage?: StepCalibrationStorageLike,
  now: () => string = () => new Date().toISOString()
): void {
  if (
    !Number.isFinite(calibration.stepLengthMeters) ||
    calibration.stepLengthMeters <= 0 ||
    calibration.stepLengthMeters >= 2 ||
    !Number.isFinite(calibration.sensitivity) ||
    calibration.sensitivity <= 0 ||
    calibration.sensitivity > 3
  ) {
    return;
  }

  const resolved = getStorage(storage);
  if (!resolved) return;

  try {
    const payload: StoredStepCalibration = {
      version: STEP_CALIBRATION_STORAGE_VERSION,
      stepLengthMeters: calibration.stepLengthMeters,
      sensitivity: calibration.sensitivity,
      updatedAt: now(),
    };
    resolved.setItem(STEP_CALIBRATION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage failures are non-fatal: calibration simply resets next session.
  }
}

export function clearStepCalibration(storage?: StepCalibrationStorageLike): void {
  const resolved = getStorage(storage);
  if (!resolved) return;
  try {
    resolved.removeItem(STEP_CALIBRATION_STORAGE_KEY);
  } catch {
    // Ignore.
  }
}

export function effectiveStepLength(
  calibration: StoredStepCalibration | null
): number {
  return calibration?.stepLengthMeters ?? DEFAULT_STEP_LENGTH_METERS;
}
