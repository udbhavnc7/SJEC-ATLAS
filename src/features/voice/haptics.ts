import type { RouteManeuver } from '@/types/navigation';

export type HapticPattern = 'left' | 'right' | 'arrival' | 'step';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  left: [65, 55, 65],
  right: 200,
  arrival: [60, 55, 60, 55, 120],
  step: 45,
};

export function isHapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function vibrateForManeuver(maneuver: RouteManeuver | undefined): boolean {
  if (!isHapticsSupported()) return false;
  const pattern: HapticPattern = maneuver?.kind === 'arrive' ? 'arrival'
    : maneuver?.turn === 'left' || maneuver?.turn === 'slight_left' || maneuver?.turn === 'sharp_left' ? 'left'
      : maneuver?.turn === 'right' || maneuver?.turn === 'slight_right' || maneuver?.turn === 'sharp_right' ? 'right'
        : 'step';
  return navigator.vibrate(PATTERNS[pattern]);
}
