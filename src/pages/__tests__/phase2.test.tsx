import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AppShell } from '@/components/layout/AppShell';
import Explore from '@/pages/Explore';

beforeEach(() => {
  window.localStorage.clear();
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => { },
      removeEventListener: () => { },
      addListener: () => { },
      removeListener: () => { },
      dispatchEvent: () => false,
    }),
  });
});

function renderExplore(initialEntry: string) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<Explore />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe('Phase 2 Outdoor Map & Manual Starting Point Verification', () => {
  it('allows manual starting-point selection without GPS permission', async () => {
    renderExplore('/');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Location unavailable · Set start/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Location unavailable · Set start/i }));
    await waitFor(() => {
      expect(screen.getByText('Set Your Starting Point')).toBeInTheDocument();
    });

    const pickerModal = screen.getByText('Set Your Starting Point').closest('div')!.parentElement!;
    fireEvent.click(within(pickerModal).getByRole('button', { name: /SJEC Main Gate/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Start: SJEC Main Gate/i })).toBeInTheDocument();
    });
  });

  it('restores startNode from QR deep-link URL and syncs sidebar layer checkboxes', async () => {
    renderExplore('/?startNode=node-ab3-main-ent');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Start: AB-III Main Entrance/i })).toBeInTheDocument();
    });

    // Toggle Food & Dining sidebar checkbox
    const foodCheckbox = screen.getByRole('checkbox', { name: /Food & Dining/i });
    fireEvent.click(foodCheckbox);
    await waitFor(() => {
      expect(foodCheckbox).toBeChecked();
      expect(screen.queryByText('Prerana Hall')).not.toBeInTheDocument();
    });
  });

  it('supports "Set as starting point" from place preview sheet', async () => {
    renderExplore('/?place=plc-lassi-cafe');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Set as starting point/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Set as starting point/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Start: Lassi Cafe/i })).toBeInTheDocument();
    });
  });
});
