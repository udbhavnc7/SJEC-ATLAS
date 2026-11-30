import { useCallback, useEffect, useState } from 'react';

export interface VoicePreferences {
  autoSpeakDirections: boolean;
  captionsOnly: boolean;
  hapticsEnabled: boolean;
  keepScreenAwake: boolean;
  speechRate: number;
}

const STORAGE_KEY = 'atlas.voice.preferences.v1';
const DEFAULT_PREFERENCES: VoicePreferences = {
  autoSpeakDirections: false,
  captionsOnly: false,
  hapticsEnabled: false,
  keepScreenAwake: false,
  speechRate: 1,
};

function readPreferences(): VoicePreferences {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return DEFAULT_PREFERENCES;
    const value: unknown = JSON.parse(stored);
    if (!value || typeof value !== 'object') return DEFAULT_PREFERENCES;
    const parsed = value as Partial<VoicePreferences>;
    const rate = typeof parsed.speechRate === 'number' ? parsed.speechRate : 1;
    return {
      autoSpeakDirections: parsed.autoSpeakDirections === true,
      captionsOnly: parsed.captionsOnly === true,
      hapticsEnabled: parsed.hapticsEnabled === true,
      keepScreenAwake: parsed.keepScreenAwake === true,
      speechRate: Math.max(0.7, Math.min(1.3, Math.round(rate * 100) / 100)),
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function persistPreferences(value: VoicePreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Voice settings are optional when storage is unavailable.
  }
}

export function useVoicePreferences() {
  const [preferences, setPreferences] = useState<VoicePreferences>(readPreferences);

  useEffect(() => {
    persistPreferences(preferences);
  }, [preferences]);

  const update = useCallback((change: Partial<VoicePreferences>) => {
    setPreferences((current) => ({ ...current, ...change }));
  }, []);

  return { preferences, update };
}
