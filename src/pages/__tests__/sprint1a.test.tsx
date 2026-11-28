import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AppShell } from '@/components/layout/AppShell';
import Explore from '@/pages/Explore';
import PlaceDetails from '@/pages/PlaceDetails';
import SettingsPage from '@/pages/Settings';

// Mock matchMedia for jsdom
beforeEach(() => {
  window.localStorage.clear();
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

function renderAt(initialEntry: string) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<Explore />} />
            <Route path="place/:placeId" element={<PlaceDetails />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe('Phase 1 Sprint 1A UI Verification', () => {
  it('renders Explore with category filtering and map interaction', async () => {
    renderAt('/');

    await waitFor(() => {
      expect(screen.getAllByText('Lassi Cafe').length).toBeGreaterThan(0);
    });

    // Click Food chip -> filters out non-food like Prerana Hall
    fireEvent.click(screen.getByRole('button', { name: 'Food' }));
    await waitFor(() => {
      expect(screen.queryByText('Prerana Hall')).not.toBeInTheDocument();
      expect(screen.getAllByText('Lassi Cafe').length).toBeGreaterThan(0);
    });

    // Click All chip -> restores all places
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    await waitFor(() => {
      expect(screen.getByText('Prerana Hall')).toBeInTheDocument();
    });

    // Click Lassi Cafe map marker -> opens preview sheet
    fireEvent.click(screen.getByRole('button', { name: 'Lassi Cafe' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /View Details/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Get Directions/i })).toBeInTheDocument();
    });
  });

  it('restores URL category filter and selected place on load', async () => {
    renderAt('/?cat=food&place=plc-lassi-cafe');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /View Details/i })).toBeInTheDocument();
      expect(screen.queryByText('Prerana Hall')).not.toBeInTheDocument();
    });
  });

  it('renders PlaceDetails for Lassi Cafe with truthful fallbacks and zero fake contacts', async () => {
    renderAt('/place/plc-lassi-cafe');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Lassi Cafe' })).toBeInTheDocument();
    });

    expect(screen.getByText('Sample data')).toBeInTheDocument();
    expect(screen.getByText('Hours not confirmed')).toBeInTheDocument();
    expect(screen.getByText('Sweet Lassi')).toBeInTheDocument();
    expect(screen.getByText('Price not verified')).toBeInTheDocument();
    // No tel: or wa.me links rendered when contacts array is empty
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(document.querySelector('a[href^="https://wa.me"]')).toBeNull();
  });

  it('persists theme selection in Settings', () => {
    renderAt('/settings');
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(localStorage.getItem('atlas-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Light' }));
    expect(localStorage.getItem('atlas-theme')).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
