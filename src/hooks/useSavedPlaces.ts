import { useCallback, useEffect, useState } from 'react';

const SAVED_KEY = 'atlas-saved-places';
const RECENT_KEY = 'atlas-recent-views';
const SYNC_EVENT = 'atlas-storage-sync';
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
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { key } }));
}

export function useSavedPlaces() {
  const [saved, setSaved] = useState<string[]>(() => readList(SAVED_KEY));
  const [recent, setRecent] = useState<string[]>(() => readList(RECENT_KEY));

  useEffect(() => {
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<{ key: string }>).detail;
      if (!detail || detail.key === SAVED_KEY) setSaved(readList(SAVED_KEY));
      if (!detail || detail.key === RECENT_KEY) setRecent(readList(RECENT_KEY));
    };
    window.addEventListener(SYNC_EVENT, onSync);
    window.addEventListener('storage', onSync);
    return () => {
      window.removeEventListener(SYNC_EVENT, onSync);
      window.removeEventListener('storage', onSync);
    };
  }, []);

  const toggleSave = useCallback((placeId: string) => {
    const current = readList(SAVED_KEY);
    const next = current.includes(placeId)
      ? current.filter((id) => id !== placeId)
      : [...current, placeId];
    writeList(SAVED_KEY, next);
    setSaved(next);
  }, []);

  const isSaved = useCallback((placeId: string) => saved.includes(placeId), [saved]);

  const addRecent = useCallback((placeId: string) => {
    const current = readList(RECENT_KEY);
    const next = [placeId, ...current.filter((id) => id !== placeId)].slice(0, MAX_RECENT);
    writeList(RECENT_KEY, next);
    setRecent(next);
  }, []);

  const clearRecent = useCallback(() => {
    writeList(RECENT_KEY, []);
    setRecent([]);
  }, []);

  const removeSaved = useCallback((placeId: string) => {
    const current = readList(SAVED_KEY);
    const next = current.filter((id) => id !== placeId);
    writeList(SAVED_KEY, next);
    setSaved(next);
  }, []);

  return { saved, recent, toggleSave, isSaved, addRecent, clearRecent, removeSaved };
}
