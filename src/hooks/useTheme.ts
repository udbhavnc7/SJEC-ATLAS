import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark' | 'night' | 'system';
export type ThemePalette = 'laterite' | 'emerald' | 'sandstone' | 'midnight' | 'forest-dark' | 'carbon' | 'night-ember' | 'night-aurora' | 'night-cobalt';

export interface AtlasThemeMeta {
  id: ThemePalette;
  label: string;
  subtitle: string;
  isDark: boolean;
  family: 'light' | 'dark' | 'night';
  swatches: [string, string, string];
}

export const ATLAS_THEMES: AtlasThemeMeta[] = [
  {
    id: 'laterite',
    label: 'SJEC Laterite',
    subtitle: 'Mangalore clay terracotta & warm campus sandstone',
    isDark: false,
    family: 'light',
    swatches: ['#FAF8F3', '#9E331E', '#166534'],
  },
  {
    id: 'emerald',
    label: 'Campus Grove',
    subtitle: 'Lush botanical canopy green on crisp meadow paper',
    isDark: false,
    family: 'light',
    swatches: ['#F3F7F2', '#166534', '#B45309'],
  },
  {
    id: 'sandstone',
    label: 'Architectural Ink',
    subtitle: 'Quiet studio monochrome & clean drafting lines',
    isDark: false,
    family: 'light',
    swatches: ['#F4F4F0', '#3F3F46', '#15803D'],
  },
  {
    id: 'midnight',
    label: 'Night Quad',
    subtitle: 'Evening courtyard charcoal & warm lantern clay',
    isDark: true,
    family: 'dark',
    swatches: ['#0F1412', '#E07A48', '#4ADE80'],
  },
  {
    id: 'forest-dark',
    label: 'Obsidian Grove',
    subtitle: 'Deep pine slate with crisp botanical mint',
    isDark: true,
    family: 'dark',
    swatches: ['#0B1215', '#34D399', '#FBBF24'],
  },
  { id: 'carbon', label: 'Carbon Studio', subtitle: 'Graphite surfaces with electric blue accents', isDark: true, family: 'dark', swatches: ['#10141E', '#60A5FA', '#A78BFA'] },
  { id: 'night-ember', label: 'Lantern Walk', subtitle: 'Warm amber campus lighting after dusk', isDark: true, family: 'night', swatches: ['#111016', '#FB923C', '#FDE68A'] },
  { id: 'night-aurora', label: 'Aurora Grove', subtitle: 'Cool teal paths through a deep green campus', isDark: true, family: 'night', swatches: ['#081719', '#2DD4BF', '#A3E635'] },
  { id: 'night-cobalt', label: 'Cobalt Evening', subtitle: 'Blue hour with soft violet highlights', isDark: true, family: 'night', swatches: ['#0C1020', '#60A5FA', '#C4B5FD'] },
];

const STORAGE_KEY = 'atlas-theme';
const PALETTE_KEY = 'atlas-palette';

const LIGHT_PALETTES = new Set<ThemePalette>(['laterite', 'emerald', 'sandstone']);
const DARK_PALETTES = new Set<ThemePalette>(ATLAS_THEMES.filter((t) => t.family === 'dark').map((t) => t.id));
const NIGHT_PALETTES = new Set<ThemePalette>(ATLAS_THEMES.filter((t) => t.family === 'night').map((t) => t.id));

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
  const activePalette = mode === 'night'
    ? NIGHT_PALETTES.has(palette) ? palette : 'night-ember'
    : resolved === 'dark'
      ? DARK_PALETTES.has(palette) ? palette : 'forest-dark'
      : LIGHT_PALETTES.has(palette) ? palette : 'laterite';
  document.documentElement.setAttribute('data-theme', activePalette);
}

export function useTheme() {
  const [mode, setModeState] = useState<ThemeMode>(getStoredTheme);
  const initialResolved: 'light' | 'dark' = mode === 'system' ? getSystemTheme() : mode === 'light' ? 'light' : 'dark';
  const [palette, setPaletteState] = useState<ThemePalette>(() => getStoredPalette(initialResolved));

  const setMode = useCallback(
    (m: ThemeMode) => {
      const nextResolved: 'light' | 'dark' = m === 'system' ? getSystemTheme() : m === 'light' ? 'light' : 'dark';
      const nextPalette: ThemePalette = m === 'night'
        ? NIGHT_PALETTES.has(palette) ? palette : 'night-ember'
        : nextResolved === 'dark'
          ? DARK_PALETTES.has(palette) ? palette : 'forest-dark'
          : LIGHT_PALETTES.has(palette) ? palette : 'laterite';
      setModeState(m);
      setPaletteState(nextPalette);
      localStorage.setItem(STORAGE_KEY, m);
      localStorage.setItem(PALETTE_KEY, nextPalette);
      applyTheme(m, nextPalette);
    },
    [palette]
  );

  const setPalette = useCallback((p: ThemePalette) => {
    const theme = ATLAS_THEMES.find((t) => t.id === p);
    const nextMode: ThemeMode = theme?.family === 'night' ? 'night' : theme?.family === 'dark' ? 'dark' : 'light';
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
