import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AppShell } from '@/components/layout/AppShell';
import SearchPage from '@/pages/Search';
import Directory from '@/pages/Directory';
import DepartmentDetails from '@/pages/DepartmentDetails';
import StaffDetails from '@/pages/StaffDetails';
import Saved from '@/pages/Saved';
import SettingsPage from '@/pages/Settings';

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove('dark', 'reduce-motion');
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

function renderRoute(initialEntry: string) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="search" element={<SearchPage />} />
            <Route path="directory" element={<Directory />} />
            <Route path="department/:deptId" element={<DepartmentDetails />} />
            <Route path="staff/:staffId" element={<StaffDetails />} />
            <Route path="saved" element={<Saved />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe('Phase 1 Sprint 1B UI Verification', () => {
  it('supports universal search with need tags, room lookup, and filter pills', async () => {
    renderRoute('/search');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Printing' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Printing' }));
    await waitFor(() => {
      expect(screen.getByText('Campus Stationery Shop')).toBeInTheDocument();
    });

    const input = screen.getByLabelText('Search SJEC ATLAS');
    fireEvent.change(input, { target: { value: '3502' } });
    await waitFor(() => {
      expect(screen.getByText(/Room 3502 — CS01/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Buildings' }));
    await waitFor(() => {
      expect(screen.getByText('No matches found')).toBeInTheDocument();
    });
  });

  it('renders organized Directory groups with inline filter', async () => {
    renderRoute('/directory');

    await waitFor(() => {
      expect(screen.getByText(/Food & Drinks/)).toBeInTheDocument();
      expect(screen.getByText(/Academic Departments/)).toBeInTheDocument();
      expect(screen.getByText(/Faculty & Staff/)).toBeInTheDocument();
      expect(screen.getByText(/Halls & Event Venues/)).toBeInTheDocument();
    });

    const filterInput = screen.getByLabelText('Filter directory');
    fireEvent.change(filterInput, { target: { value: 'Lassi' } });
    await waitFor(() => {
      expect(screen.getByText('Lassi Cafe')).toBeInTheDocument();
      expect(screen.queryByText('Prerana Hall')).not.toBeInTheDocument();
    });
  });

  it('renders DepartmentDetails with HOD highlight and honest contact fallback', async () => {
    renderRoute('/department/dept-cse');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Computer Science & Engineering' })).toBeInTheDocument();
    });

    expect(screen.getByText('Head of Department')).toBeInTheDocument();
    expect(screen.getAllByText('Department Head (Sample Placeholder)').length).toBeGreaterThan(0);
    expect(screen.getByText('Official department contacts pending verification from sjec.ac.in')).toBeInTheDocument();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
  });

  it('renders StaffDetails privacy-safely with no fabricated phone numbers', async () => {
    renderRoute('/staff/staff-sample-hod-cse');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Department Head (Sample Placeholder)' })).toBeInTheDocument();
    });

    expect(screen.getByText('Direct contact not published — contact department office')).toBeInTheDocument();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(document.querySelector('a[href^="https://wa.me"]')).toBeNull();
  });

  it('persists routing preference, step length, and reduced motion in Settings', () => {
    renderRoute('/settings');

    fireEvent.click(screen.getByRole('radio', { name: /Avoid stairs/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase step length' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Toggle reduced motion' }));

    const savedPrefs = JSON.parse(window.localStorage.getItem('atlas-preferences') ?? '{}');
    expect(savedPrefs.defaultRoutePreference).toBe('avoid_stairs');
    expect(savedPrefs.stepLengthMeters).toBe(0.75);
    expect(savedPrefs.reducedMotion).toBe(true);
    expect(document.documentElement.classList.contains('reduce-motion')).toBe(true);
  });

  it('renders Saved places from localStorage and supports removal', async () => {
    window.localStorage.setItem('atlas-saved-places', JSON.stringify(['plc-lassi-cafe']));
    renderRoute('/saved');

    await waitFor(() => {
      expect(screen.getByText('Lassi Cafe')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove Lassi Cafe from saved' }));
    await waitFor(() => {
      expect(screen.getByText('No saved places')).toBeInTheDocument();
    });
  });
});
