import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import fs from 'fs';
import path from 'path';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AppShell } from '@/components/layout/AppShell';
import Explore from '@/pages/Explore';

const AB3_GROUND_SVG = fs.readFileSync(
  path.resolve(process.cwd(), 'public/floors/ab3/ground.svg'),
  'utf-8'
);
const AB3_FLOOR5_SVG = fs.readFileSync(
  path.resolve(process.cwd(), 'public/floors/ab3/floor-5.svg'),
  'utf-8'
);
const AB3_FLOOR7_SVG = fs.readFileSync(
  path.resolve(process.cwd(), 'public/floors/ab3/floor-7.svg'),
  'utf-8'
);

const AB4_GROUND_SVG = fs.readFileSync(
  path.resolve(process.cwd(), 'public/floors/ab4/ground.svg'),
  'utf-8'
);

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const text = url.includes('ab4/ground.svg')
        ? AB4_GROUND_SVG
        : url.includes('floor-5.svg')
        ? AB3_FLOOR5_SVG
        : url.includes('floor-7.svg')
        ? AB3_FLOOR7_SVG
        : AB3_GROUND_SVG;
      return Promise.resolve({
        ok: true,
        text: () => Promise.resolve(text),
      });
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

describe('Explore 3D Building, Floor Buttons & Room Space Breakdown', () => {
  it('shows floor selector buttons and room space breakdown when tapping AB-III', async () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<Explore />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Building Academic Block III' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Building Academic Block III' }));

    const panel = screen.getByRole('complementary', { name: /Campus places discovery panel/i });
    const scoped = within(panel);

    await waitFor(() => {
      expect(scoped.getByRole('heading', { name: 'Academic Block III' })).toBeInTheDocument();
    });

    expect(scoped.getByRole('button', { name: /Ground Floor/i })).toBeInTheDocument();
    const floor5Btn = scoped.getByRole('button', { name: /Fifth Floor/i });
    expect(floor5Btn).toBeInTheDocument();
    expect(scoped.getByRole('button', { name: /Seventh Floor/i })).toBeInTheDocument();

    fireEvent.click(floor5Btn);
    await waitFor(() => {
      expect(scoped.getByText(/3502 · CS01 \/ NoSQL \/ SSCD Lab/)).toBeInTheDocument();
      expect(scoped.getAllByText(/20\.4×10\.3m/).length).toBeGreaterThan(0);
    });

    fireEvent.click(scoped.getByRole('button', { name: /Seventh Floor/i }));
    await waitFor(() => {
      expect(scoped.getAllByText(/Spoorthi Conference Hall/).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Building Academic Block IV — Civil Engineering' }));
    await waitFor(() => {
      expect(scoped.getByText(/AB-IV Open Floorplate \(Pending Survey\)/i)).toBeInTheDocument();
      expect(scoped.getByText(/Schematic space proportions/i)).toBeInTheDocument();
    });
  });
});
