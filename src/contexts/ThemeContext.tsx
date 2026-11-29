import { createContext, useContext, type ReactNode } from 'react';
import { useTheme, type ThemeMode, type ThemePalette } from '@/hooks/useTheme';

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: 'light' | 'dark';
  nightMode: boolean;
  palette: ThemePalette;
  setMode: (m: ThemeMode) => void;
  setPalette: (p: ThemePalette) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useThemeContext() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useThemeContext must be used within ThemeProvider');
  return ctx;
}
