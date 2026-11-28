import { useCallback, useEffect, useState } from 'react';

const SAVED_KEY = 'atlas-saved-places';
const RECENT_KEY = 'atlas-recent-views';
const MAX_RECENT = 20;

function readList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: string[]) {
  localStorage.setItem(key, JSON.stringify(list));
}

export function useSavedPlaces() {
  const [saved, setSaved] = useState<string[]>(() => readList(SAVED_KEY));
  const [recent, setRecent] = useState<string[]>(() => readList(RECENT_KEY));

  useEffect(() => { writeList(SAVED_KEY, saved); }, [saved]);
  useEffect(() => { writeList(RECENT_KEY, recent); }, [recent]);

  const toggleSave = useCallback((placeId: string) => {
    setSaved(prev =>
      prev.includes(placeId) ? prev.filter(id => id !== placeId) : [...prev, placeId]
    );
  }, []);

  const isSaved = useCallback((placeId: string) => saved.includes(placeId), [saved]);

  const addRecent = useCallback((placeId: string) => {
    setRecent(prev => {
      const filtered = prev.filter(id => id !== placeId);
      return [placeId, ...filtered].slice(0, MAX_RECENT);
    });
  }, []);

  const clearRecent = useCallback(() => setRecent([]), []);
  const removeSaved = useCallback((placeId: string) => {
    setSaved(prev => prev.filter(id => id !== placeId));
  }, []);

  return { saved, recent, toggleSave, isSaved, addRecent, clearRecent, removeSaved };
}
