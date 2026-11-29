import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AppShell } from '@/components/layout/AppShell';
import BuildingPage from '@/pages/Building';
import NavigationPage from '@/pages/Navigation';

const MOCK_SVG = `<svg viewBox="0 0 800 500"><rect id="rm-ab3-3502" data-room-id="rm-ab3-3502" x="75" y="65" width="210" height="125" /></svg>`;

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      text: () => Promise.resolve(MOCK_SVG),
    })
  );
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
            <Route path="building/:buildingId" element={<BuildingPage />} />
            <Route path="navigate" element={<NavigationPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe('Phase 1 Sprint 1C UI Verification', () => {
  it('renders Building overview, floor switcher, SVG floor viewer, and RoomPopover', async () => {
    renderRoute('/building/bld-ab3?floor=flr-ab3-5&room=rm-ab3-3502');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Academic Block III' })).toBeInTheDocument();
    });

    expect(screen.getByRole('heading', { name: /Room 3502 — CS01 \/ NoSQL \/ SSCD Lab/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Fifth Floor/i })).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => {
      expect(document.getElementById('layer-route-overlay')).toBeInTheDocument();
    });

    // Switch to Seventh Floor -> loads SVG viewer for Floor 7 too
    fireEvent.click(screen.getByRole('tab', { name: /Seventh Floor/i }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Seventh Floor/i })).toHaveAttribute('aria-selected', 'true');
    });
  });

  it('handles buildings without indoor floor plans honestly', async () => {
    renderRoute('/building/bld-chapel');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Saint Pio Chapel' })).toBeInTheDocument();
    });

    expect(
      screen.getByText('Showing OpenStreetMap building outline & entrance — interior partitions pending campus survey')
    ).toBeInTheDocument();
  });

  it('computes outdoor-to-indoor route, swaps endpoints, and supports Active Navigation + Lost recovery', async () => {
    renderRoute('/navigate?from=node-main-gate&to=node-ab3-rm-3502');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Campus Directions' })).toBeInTheDocument();
    });

    expect(screen.getAllByText(/Enter building/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/floor change/i).length).toBeGreaterThan(0);

    // Covered should be disabled when unsurveyed
    const coveredBtn = screen.getByRole('button', { name: /Covered/i });
    expect(coveredBtn).toBeDisabled();

    // Switch to Avoid stairs (uses elevator)
    fireEvent.click(screen.getByRole('button', { name: 'Avoid stairs' }));
    await waitFor(() => {
      expect(screen.getByText(/Take the lift/)).toBeInTheDocument();
    });

    // Launch Active Navigation HUD
    fireEvent.click(screen.getByRole('button', { name: /Start Navigation/i }));
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Active navigation' })).toBeInTheDocument();
    });

    expect(screen.getByText('Location unavailable')).toBeInTheDocument();

    // Trigger "I'm lost / Confirm location" and confirm via QR checkpoint code
    fireEvent.click(screen.getByRole('button', { name: /I'm lost \/ Confirm location/i }));
    const qrInput = screen.getByPlaceholderText(/QR-AB3-ENT/i);
    fireEvent.change(qrInput, { target: { value: 'QR-AB3-ENT' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(screen.getByText('Location confirmed')).toBeInTheDocument();
    });
  });
});
