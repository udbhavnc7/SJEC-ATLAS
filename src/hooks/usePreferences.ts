import { useCallback, useEffect, useState } from 'react';
import type { RoutePreference } from '@/types/navigation';

export interface AtlasPreferences {
  defaultRoutePreference: RoutePreference;
  stepLengthMeters: number;
  reducedMotion: boolean;
}

const PREFS_KEY = 'atlas-preferences';

const DEFAULT_PREFS: AtlasPreferences = {
  defaultRoutePreference: 'fastest',
  stepLengthMeters: 0.7,
  reducedMotion: false,
};

function readPrefs(): AtlasPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<AtlasPreferences>;
    return {
      defaultRoutePreference: parsed.defaultRoutePreference ?? DEFAULT_PREFS.defaultRoutePreference,
      stepLengthMeters:
        typeof parsed.stepLengthMeters === 'number' && parsed.stepLengthMeters >= 0.45 && parsed.stepLengthMeters <= 1.1
          ? parsed.stepLengthMeters
          : DEFAULT_PREFS.stepLengthMeters,
      reducedMotion: Boolean(parsed.reducedMotion),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function usePreferences() {
  const [prefs, setPrefs] = useState<AtlasPreferences>(readPrefs);

  useEffect(() => {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    document.documentElement.classList.toggle('reduce-motion', prefs.reducedMotion);
  }, [prefs]);

  const setDefaultRoutePreference = useCallback((defaultRoutePreference: RoutePreference) => {
    setPrefs((prev) => ({ ...prev, defaultRoutePreference }));
  }, []);

  const setStepLengthMeters = useCallback((meters: number) => {
    const clamped = Math.min(1.0, Math.max(0.5, Math.round(meters * 100) / 100));
    setPrefs((prev) => ({ ...prev, stepLengthMeters: clamped }));
  }, []);

  const setReducedMotion = useCallback((reducedMotion: boolean) => {
    setPrefs((prev) => ({ ...prev, reducedMotion }));
  }, []);

  return { prefs, setDefaultRoutePreference, setStepLengthMeters, setReducedMotion };
}
