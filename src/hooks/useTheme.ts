import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark' | 'night' | 'system';
export type ThemePalette = 'laterite' | 'emerald' | 'sandstone' | 'midnight' | 'forest-dark';

export interface AtlasThemeMeta {
  id: ThemePalette;
  label: string;
  subtitle: string;
  isDark: boolean;
  swatches: [string, string, string];
}

export const ATLAS_THEMES: AtlasThemeMeta[] = [
  {
    id: 'laterite',
    label: 'SJEC Laterite',
    subtitle: 'Mangalore clay terracotta & warm campus sandstone',
    isDark: false,
    swatches: ['#FAF8F3', '#9E331E', '#166534'],
  },
  {
    id: 'emerald',
    label: 'Campus Grove',
    subtitle: 'Lush botanical canopy green on crisp meadow paper',
    isDark: false,
    swatches: ['#F3F7F2', '#166534', '#B45309'],
  },
  {
    id: 'sandstone',
    label: 'Architectural Ink',
    subtitle: 'Quiet studio monochrome & clean drafting lines',
    isDark: false,
    swatches: ['#F4F4F0', '#3F3F46', '#15803D'],
  },
  {
    id: 'midnight',
    label: 'Night Quad',
    subtitle: 'Evening courtyard charcoal & warm lantern clay',
    isDark: true,
    swatches: ['#0F1412', '#E07A48', '#4ADE80'],
  },
  {
    id: 'forest-dark',
    label: 'Obsidian Grove',
    subtitle: 'Deep pine slate with crisp botanical mint',
    isDark: true,
    swatches: ['#0B1215', '#34D399', '#FBBF24'],
  },
];

const STORAGE_KEY = 'atlas-theme';
const PALETTE_KEY = 'atlas-palette';

const LIGHT_PALETTES = new Set<ThemePalette>(['laterite', 'emerald', 'sandstone']);
const DARK_PALETTES = new Set<ThemePalette>(['midnight', 'forest-dark']);

function getSystemTheme(): 'light' | 'dark' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getStoredTheme(): ThemeMode {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'light' || stored === 'dark' || stored === 'night' || stored === 'system') return stored;
  return 'light';
}

function getStoredPalette(resolved: 'light' | 'dark'): ThemePalette {
  const stored = localStorage.getItem(PALETTE_KEY) as ThemePalette | null;
  if (stored && ATLAS_THEMES.some((t) => t.id === stored)) return stored;
  return resolved === 'dark' ? 'midnight' : 'laterite';
}

function applyTheme(mode: ThemeMode, palette: ThemePalette) {
  const resolved = mode === 'system' ? getSystemTheme() : mode === 'light' ? 'light' : 'dark';
  document.documentElement.classList.toggle('dark', resolved === 'dark');
  document.documentElement.setAttribute('data-mode', mode);
  const activePalette =
    mode === 'night'
      ? 'midnight'
      : resolved === 'dark'
      ? DARK_PALETTES.has(palette)
        ? palette
        : 'midnight'
      : LIGHT_PALETTES.has(palette)
      ? palette
      : 'laterite';
  document.documentElement.setAttribute('data-theme', activePalette);
}

export function useTheme() {
  const [mode, setModeState] = useState<ThemeMode>(getStoredTheme);
  const initialResolved: 'light' | 'dark' = mode === 'system' ? getSystemTheme() : mode === 'light' ? 'light' : 'dark';
  const [palette, setPaletteState] = useState<ThemePalette>(() => getStoredPalette(initialResolved));

  const setMode = useCallback(
    (m: ThemeMode) => {
      const nextResolved: 'light' | 'dark' = m === 'system' ? getSystemTheme() : m === 'light' ? 'light' : 'dark';
      const nextPalette: ThemePalette =
        m === 'night'
          ? 'midnight'
          : nextResolved === 'dark'
          ? DARK_PALETTES.has(palette) && palette !== 'midnight'
            ? palette
            : 'forest-dark'
          : LIGHT_PALETTES.has(palette)
          ? palette
          : 'laterite';
      setModeState(m);
      setPaletteState(nextPalette);
      localStorage.setItem(STORAGE_KEY, m);
      localStorage.setItem(PALETTE_KEY, nextPalette);
      applyTheme(m, nextPalette);
    },
    [palette]
  );

  const setPalette = useCallback((p: ThemePalette) => {
    const isDark = DARK_PALETTES.has(p);
    const nextMode: ThemeMode = isDark ? (p === 'midnight' ? 'night' : 'dark') : 'light';
    setPaletteState(p);
    setModeState(nextMode);
    localStorage.setItem(PALETTE_KEY, p);
    localStorage.setItem(STORAGE_KEY, nextMode);
    applyTheme(nextMode, p);
  }, []);

  useEffect(() => {
    applyTheme(mode, palette);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => {
      if (mode === 'system') applyTheme('system', palette);
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [mode, palette]);

  const resolved: 'light' | 'dark' = mode === 'system' ? getSystemTheme() : mode === 'light' ? 'light' : 'dark';

  return { mode, resolved, nightMode: mode === 'night', palette, setMode, setPalette };
}
