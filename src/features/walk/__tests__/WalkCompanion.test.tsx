import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/ui-v2/i18n';
import WalkCompanionPage from '../WalkCompanionPage';
import { WALK_SESSION_STORAGE_KEY } from '../walkSession';

function renderWalk(initialEntry = '/walk?from=node-admin-main-ent&to=node-admin-sanjosh-hall&flags=ui_v2,walk_mode') {
  return render(
    <LocaleProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/walk" element={<WalkCompanionPage />} />
          <Route path="/" element={<div>Explore Home</div>} />
        </Routes>
      </MemoryRouter>
    </LocaleProvider>
  );
}

describe('WalkCompanionPage (WO-10)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('starts a walk, refuses to auto-advance past stairs on step estimates, switches language mid-route, and arrives', async () => {
    renderWalk();

    const startButton = await screen.findByRole('button', { name: /Start walking/i });
    fireEvent.click(startButton);

    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Location unavailable')).toBeInTheDocument();

    // Open options and add manual steps on a decision step (enter building -> stairs).
    fireEvent.click(screen.getByRole('button', { name: /Walk options & step calibration/i }));
    const plusOne = screen.getByRole('button', { name: /\+1 step/i });
    for (let i = 0; i < 30; i += 1) {
      fireEvent.click(plusOne);
    }
    // Must never auto-advance past decision point!
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();

    // Confirm step 1 -> step 2 (stairs).
    fireEvent.click(screen.getByRole('button', { name: /Confirm & next/i }));
    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
    expect(screen.getByText('Location confirmed')).toBeInTheDocument();

    // Switch language mid-route to Kannada without recalculating route.
    fireEvent.click(screen.getByRole('button', { name: /Guidance language/i }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /ಕನ್ನಡ/ }));
    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
    expect(screen.getByText(/Draft route text/)).toBeInTheDocument();

    // Confirm step 2 -> step 3 (final step), then confirm arrival.
    fireEvent.click(screen.getByRole('button', { name: /Confirm & next/i }));
    expect(screen.getByText('Step 3 of 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm arrival/i }));
    expect(screen.getByText(/You have reached Sanjosh Hall/i)).toBeInTheDocument();
  });

  it('persists active walk session and resumes at the exact step after a page refresh', async () => {
    const first = renderWalk('/walk?from=node-admin-main-ent&to=node-admin-sanjosh-hall&flags=ui_v2,walk_mode');
    fireEvent.click(await screen.findByRole('button', { name: /Start walking/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm & next/i }));
    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
    expect(localStorage.getItem(WALK_SESSION_STORAGE_KEY)).not.toBeNull();
    first.unmount();

    // Re-mount at /walk without route params (simulating browser reload).
    renderWalk('/walk?flags=ui_v2,walk_mode');
    await waitFor(() => {
      expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
    });
    expect(screen.getByText('Location confirmed')).toBeInTheDocument();
  });

  it('recovers via I am lost QR checkpoint and recalculates off-route location', async () => {
    renderWalk('/walk?from=node-admin-main-ent&to=node-admin-sanjosh-hall&flags=ui_v2,walk_mode');
    fireEvent.click(await screen.findByRole('button', { name: /Start walking/i }));

    fireEvent.click(screen.getByRole('button', { name: /I'm lost/i }));
    const qrInput = screen.getByLabelText(/QR checkpoint code or link/i);
    fireEvent.change(qrInput, { target: { value: 'node-admin-ug-upper-staircase' } });
    fireEvent.click(screen.getByRole('button', { name: /^Confirm$/i }));

    await waitFor(() => {
      expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
    });
    expect(screen.getByText('Location confirmed')).toBeInTheDocument();
  });
});
