import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ContactActions, FloorSwitcher, SearchField, VerificationBadge } from '../components';

describe('UI V2 components', () => {
  it('keeps the search field labelled and the voice placeholder disabled until connected', () => {
    render(<SearchField label="Find a room" placeholder="Room number" value="" onChange={() => {}} />);

    expect(screen.getByRole('searchbox', { name: 'Find a room' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use voice search' })).toBeDisabled();
  });

  it('uses a visible label and symbol for every verification state', () => {
    render(
      <div>
        <VerificationBadge status="verified" />
        <VerificationBadge status="needs-review" />
        <VerificationBadge status="unverified" />
        <VerificationBadge status="unavailable" />
      </div>
    );

    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('Needs review')).toBeInTheDocument();
    expect(screen.getByText('Unverified')).toBeInTheDocument();
    expect(screen.getByText('Temporarily unavailable')).toBeInTheDocument();
  });

  it('does not render contact actions until a channel is approved', () => {
    const { rerender } = render(<ContactActions phone="+910000000000" />);
    expect(screen.queryByRole('group', { name: 'Contact options' })).not.toBeInTheDocument();

    rerender(<ContactActions approved phone="+910000000000" email="atlas@example.invalid" />);
    expect(screen.getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:+910000000000');
    expect(screen.getByRole('link', { name: 'Email' })).toHaveAttribute('href', 'mailto:atlas@example.invalid');
  });

  it('makes floor selection state available to assistive technology', () => {
    function FloorExample() {
      const [floor, setFloor] = useState('Ground');
      return <FloorSwitcher floors={['Ground', 'First']} selected={floor} onSelect={setFloor} />;
    }

    render(<FloorExample />);
    expect(screen.getByRole('button', { name: 'Ground' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'First' }));
    expect(screen.getByRole('button', { name: 'First' })).toHaveAttribute('aria-pressed', 'true');
  });
});
