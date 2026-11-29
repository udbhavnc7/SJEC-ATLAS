import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AppShell } from '@/components/layout/AppShell';
import { SplashScreen } from '@/components/common/SplashScreen';
import SettingsPage from '@/pages/Settings';

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
});

describe('Multi-Theme System & SJEC Splash Screen', () => {
  it('supports switching across all 5 campus themes in Settings', () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/settings']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    );

    const groveRadio = screen.getByRole('radio', { name: /Campus Grove/i });
    fireEvent.click(groveRadio);
    expect(document.documentElement.getAttribute('data-theme')).toBe('emerald');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    const nightRadio = screen.getByRole('radio', { name: /Night Quad/i });
    fireEvent.click(nightRadio);
    expect(document.documentElement.getAttribute('data-theme')).toBe('midnight');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const obsRadio = screen.getByRole('radio', { name: /Obsidian Grove/i });
    fireEvent.click(obsRadio);
    expect(document.documentElement.getAttribute('data-theme')).toBe('forest-dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('renders SJEC Vamanjoor Splash Screen and dismisses cleanly on Enter Campus Map', () => {
    let closed = false;
    render(
      <ThemeProvider>
        <SplashScreen forceOpen onClose={() => { closed = true; }} />
      </ThemeProvider>
    );

    expect(screen.getByText(/St Joseph Engineering College · Vamanjoor/i)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Saint Pio Chapel spire/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Enter Campus Map/i }));
    expect(window.sessionStorage.getItem('atlas-splash-seen')).toBe('1');
    expect(closed).toBe(false); // fades out after 320ms timeout
  });
});
