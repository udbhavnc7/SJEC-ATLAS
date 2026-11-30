import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppErrorBoundary } from '../AppErrorBoundary';

function BrokenView(): never {
  throw new Error('test rendering failure');
}

describe('AppErrorBoundary', () => {
  it('shows a recovery path when a child view throws', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <AppErrorBoundary>
        <BrokenView />
      </AppErrorBoundary>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('This view could not load');
    expect(screen.getByRole('link', { name: 'Return to Explore' })).toHaveAttribute('href', import.meta.env.BASE_URL);
    consoleError.mockRestore();
  });
});
