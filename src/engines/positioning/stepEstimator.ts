import type { UserPositionState } from '../../types/navigation';

export type StepSensitivity = 'firm' | 'normal' | 'light';

export interface StepEstimatorConfig {
  /** Calibrated stride length in meters (0.45 – 1.00 m). */
  stepLengthMeters: number;
  sensitivity: StepSensitivity;
  /** Refractory period preventing double-counting one footfall. */
  minStepIntervalMs: number;
  /** Smoothing factor for the accelerometer magnitude signal. */
  smoothingAlpha: number;
  /** Slow baseline tracker for gravity / sensor bias. */
  baselineAlpha: number;
}

export interface StepSample {
  /** Acceleration magnitude in m/s² (including gravity, ~9.81 at rest). */
  magnitude: number;
  timestamp: number;
}

export interface StepEstimatorState {
  smoothedMagnitude: number | null;
  baseline: number;
  isRising: boolean;
  peakDeviation: number;
  lastStepAt: number | null;
  stepCount: number;
  distanceMeters: number;
}

export const MIN_STEP_LENGTH_METERS = 0.45;
export const MAX_STEP_LENGTH_METERS = 1.0;
export const DEFAULT_STEP_LENGTH_METERS = 0.7;

/**
 * Deviation-from-baseline thresholds. `firm` requires a pronounced footfall
 * peak, `light` accepts gentler movement (e.g. a slow walk while holding a
 * phone loosely).
 */
export const STEP_THRESHOLDS: Record<StepSensitivity, number> = {
  firm: 1.6,
  normal: 1.1,
  light: 0.7,
};

const DEFAULT_CONFIG: StepEstimatorConfig = {
  stepLengthMeters: DEFAULT_STEP_LENGTH_METERS,
  sensitivity: 'normal',
  minStepIntervalMs: 280,
  smoothingAlpha: 0.4,
  baselineAlpha: 0.02,
};

export function clampStepLength(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_STEP_LENGTH_METERS;
  return Math.min(MAX_STEP_LENGTH_METERS, Math.max(MIN_STEP_LENGTH_METERS, value));
}

export function resolveStepEstimatorConfig(
  config: Partial<StepEstimatorConfig> = {}
): StepEstimatorConfig {
  return {
    ...DEFAULT_CONFIG,
    ...config,
    stepLengthMeters: clampStepLength(config.stepLengthMeters ?? DEFAULT_CONFIG.stepLengthMeters),
  };
}

export function createStepEstimatorState(): StepEstimatorState {
  return {
    smoothedMagnitude: null,
    baseline: 0,
    isRising: false,
    peakDeviation: 0,
    lastStepAt: null,
    stepCount: 0,
    distanceMeters: 0,
  };
}

export function resetStepEstimator(): StepEstimatorState {
  return createStepEstimatorState();
}

/**
 * Pure accelerometer peak detector. Feed DeviceMotion acceleration magnitudes;
 * it returns a new state plus whether this sample completed a step.
 *
 * It is intentionally conservative: a step is only counted after a clear peak
 * followed by a release, with a refractory interval. It never emits a
 * `confirmed` position — callers must keep confidence at `estimated`.
 */
export function processStepSample(
  state: StepEstimatorState,
  sample: StepSample,
  config: Partial<StepEstimatorConfig> = {}
): { state: StepEstimatorState; stepDetected: boolean } {
  const resolved = resolveStepEstimatorConfig(config);
  const threshold = STEP_THRESHOLDS[resolved.sensitivity];

  if (state.smoothedMagnitude === null) {
    return {
      state: {
        ...state,
        smoothedMagnitude: sample.magnitude,
        baseline: sample.magnitude,
        isRising: false,
        peakDeviation: 0,
      },
      stepDetected: false,
    };
  }

  const smoothed =
    state.smoothedMagnitude + resolved.smoothingAlpha * (sample.magnitude - state.smoothedMagnitude);
  const baseline = state.baseline + resolved.baselineAlpha * (smoothed - state.baseline);
  const deviation = smoothed - baseline;

  let isRising = state.isRising;
  let peakDeviation = state.peakDeviation;
  let lastStepAt = state.lastStepAt;
  let stepCount = state.stepCount;
  let distanceMeters = state.distanceMeters;
  let stepDetected = false;

  if (deviation > threshold) {
    isRising = true;
    peakDeviation = Math.max(peakDeviation, deviation);
  }

  const released = isRising && deviation < threshold * 0.35;
  if (released) {
    const elapsed = lastStepAt === null ? Infinity : sample.timestamp - lastStepAt;
    if (elapsed >= resolved.minStepIntervalMs) {
      stepCount += 1;
      distanceMeters += resolved.stepLengthMeters;
      lastStepAt = sample.timestamp;
      stepDetected = true;
    }
    isRising = false;
    peakDeviation = 0;
  }

  return {
    state: {
      smoothedMagnitude: smoothed,
      baseline,
      isRising,
      peakDeviation,
      lastStepAt,
      stepCount,
      distanceMeters,
    },
    stepDetected,
  };
}

/**
 * Manual `+1 step` fallback for denied sensors / desktop testing. Still only
 * ever drives `estimated` progress — never a confirmed anchor.
 */
export function recordManualStep(
  state: StepEstimatorState,
  config: Partial<StepEstimatorConfig> = {}
): StepEstimatorState {
  const resolved = resolveStepEstimatorConfig(config);
  return {
    ...state,
    stepCount: state.stepCount + 1,
    distanceMeters: state.distanceMeters + resolved.stepLengthMeters,
  };
}

export function estimateDistanceMeters(stepCount: number, stepLengthMeters: number): number {
  return Math.max(0, stepCount) * clampStepLength(stepLengthMeters);
}

export interface SegmentProgress {
  ratio: number;
  remainingMeters: number;
  isComplete: boolean;
}

/**
 * Progress along the *current* route segment only. This is deliberately a
 * relative estimate; the UI must not present it as a verified position.
 */
export function estimateSegmentProgress(
  travelledMeters: number,
  segmentDistanceMeters: number
): SegmentProgress {
  if (!Number.isFinite(segmentDistanceMeters) || segmentDistanceMeters <= 0) {
    return { ratio: 0, remainingMeters: 0, isComplete: false };
  }
  const ratio = Math.min(1, Math.max(0, travelledMeters / segmentDistanceMeters));
  return {
    ratio,
    remainingMeters: Math.max(0, segmentDistanceMeters - travelledMeters),
    isComplete: ratio >= 1,
  };
}

/**
 * Applies estimated step movement to a position state. A confirmed anchor is
 * downgraded to `estimated` once unconfirmed movement exceeds the drift
 * threshold, and the exact node id is dropped so the UI cannot imply precision
 * it does not have.
 */
export const CONFIRMED_DRIFT_DISTANCE_METERS = 25;

export function applyStepMovementToPosition(
  position: UserPositionState,
  additionalMeters: number,
  now: number = Date.now(),
  driftThresholdMeters: number = CONFIRMED_DRIFT_DISTANCE_METERS
): UserPositionState {
  const travelled = (position.unconfirmedDistanceMeters ?? 0) + Math.max(0, additionalMeters);

  if (position.confidence === 'confirmed' && travelled >= driftThresholdMeters) {
    return {
      ...position,
      confidence: 'estimated',
      source: 'step_estimate',
      nodeId: undefined,
      unconfirmedDistanceMeters: travelled,
      updatedAt: now,
    };
  }

  if (position.confidence === 'confirmed') {
    return {
      ...position,
      unconfirmedDistanceMeters: travelled,
      updatedAt: now,
    };
  }

  if (position.confidence === 'unavailable') {
    // Steps provide relative movement only; without an anchor they cannot
    // produce an honest absolute position, so confidence stays unavailable.
    return {
      ...position,
      unconfirmedDistanceMeters: travelled,
      updatedAt: now,
    };
  }

  return {
    ...position,
    confidence: position.confidence,
    source: 'step_estimate',
    unconfirmedDistanceMeters: travelled,
    updatedAt: now,
  };
}
