import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createStepEstimatorState,
  processStepSample,
  recordManualStep,
  type StepSensitivity,
} from '@/engines/positioning/stepEstimator';
import { MAX_STRIDE_METERS, MIN_STRIDE_METERS } from './walkSession';

interface Options {
  strideMeters: number;
  sensitivity?: StepSensitivity;
  active: boolean;
  onDistanceDelta: (meters: number) => void;
  onCalibrateStride: (strideMeters: number) => void;
}

const CALIBRATION_TARGET_STEPS = 10;
const CALIBRATION_NOMINAL_DISTANCE_METERS = 7;

export function useWalkStepTracker({
  strideMeters,
  sensitivity = 'normal',
  active,
  onDistanceDelta,
  onCalibrateStride,
}: Options) {
  const estimatorRef = useRef(createStepEstimatorState());
  const [stepCount, setStepCount] = useState(0);
  const [motionEnabled, setMotionEnabled] = useState(false);
  const [calibrating, setCalibrating] = useState(false);
  const [calibrationSteps, setCalibrationSteps] = useState(0);
  const [motionSupported] = useState(
    () => typeof window !== 'undefined' && 'DeviceMotionEvent' in window
  );

  const onDistanceDeltaRef = useRef(onDistanceDelta);
  useEffect(() => {
    onDistanceDeltaRef.current = onDistanceDelta;
  });

  const applyStride = useCallback(
    (steps: number) => {
      setStepCount((count) => count + steps);
      if (calibrating) {
        setCalibrationSteps((count) => count + steps);
      }
      onDistanceDeltaRef.current(steps * strideMeters);
    },
    [calibrating, strideMeters]
  );

  const addManualStep = useCallback(() => {
    estimatorRef.current = recordManualStep(estimatorRef.current, {
      stepLengthMeters: strideMeters,
      sensitivity,
    });
    applyStride(1);
  }, [applyStride, sensitivity, strideMeters]);

  const startCalibration = useCallback(() => {
    setCalibrationSteps(0);
    setCalibrating(true);
  }, []);

  const cancelCalibration = useCallback(() => {
    setCalibrating(false);
    setCalibrationSteps(0);
  }, []);

  const finishCalibration = useCallback(() => {
    const steps = Math.max(1, calibrationSteps || CALIBRATION_TARGET_STEPS);
    const computed = Math.round((CALIBRATION_NOMINAL_DISTANCE_METERS / steps) * 100) / 100;
    const clamped = Math.max(MIN_STRIDE_METERS, Math.min(MAX_STRIDE_METERS, computed));
    setCalibrating(false);
    setCalibrationSteps(0);
    onCalibrateStride(clamped);
    return clamped;
  }, [calibrationSteps, onCalibrateStride]);

  const enableMotion = useCallback(async () => {
    if (!motionSupported) return false;
    const MotionEvent = window.DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof MotionEvent?.requestPermission === 'function') {
      try {
        const result = await MotionEvent.requestPermission();
        if (result !== 'granted') return false;
      } catch {
        return false;
      }
    }
    setMotionEnabled(true);
    return true;
  }, [motionSupported]);

  const disableMotion = useCallback(() => {
    setMotionEnabled(false);
  }, []);

  useEffect(() => {
    if (!active || !motionEnabled || !motionSupported) return;
    const onMotion = (event: DeviceMotionEvent) => {
      const accel = event.accelerationIncludingGravity ?? event.acceleration;
      if (!accel) return;
      const x = accel.x ?? 0;
      const y = accel.y ?? 0;
      const z = accel.z ?? 0;
      const magnitude = Math.hypot(x, y, z);
      if (!Number.isFinite(magnitude) || magnitude === 0) return;
      const next = processStepSample(
        estimatorRef.current,
        { magnitude, timestamp: Date.now() },
        { stepLengthMeters: strideMeters, sensitivity }
      );
      estimatorRef.current = next.state;
      if (next.stepDetected) {
        applyStride(1);
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [active, applyStride, motionEnabled, motionSupported, sensitivity, strideMeters]);

  return {
    stepCount,
    motionSupported,
    motionEnabled,
    calibrating,
    calibrationSteps,
    calibrationTargetSteps: CALIBRATION_TARGET_STEPS,
    addManualStep,
    enableMotion,
    disableMotion,
    startCalibration,
    cancelCalibration,
    finishCalibration,
  };
}
