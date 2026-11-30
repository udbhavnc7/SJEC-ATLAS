import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { BottomSheet, ContactActions, FloorSwitcher, SearchField, VerificationBadge, type BottomSheetSnap } from '../components';

describe('UI V2 components', () => {
  it('keeps the search field labelled and the voice placeholder disabled until connected', () => {
    render(<SearchField label="Find a room" placeholder="Room number" value="" onChange={() => {}} />);

    expect(screen.getByRole('searchbox', { name: 'Find a room' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use voice search' })).toBeDisabled();
  });

  it('submits the typed search value with the persistent search form', () => {
    let submitted = '';
    render(
      <SearchField
        label="Find a room"
        placeholder="Room number"
        value="3502"
        onChange={() => {}}
        onSubmit={() => { submitted = '3502'; }}
      />
    );

    fireEvent.submit(screen.getByRole('searchbox', { name: 'Find a room' }).closest('form')!);
    expect(submitted).toBe('3502');
    expect(screen.getByRole('button', { name: 'Search' })).toHaveAttribute('type', 'submit');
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

  it('cycles the three bottom-sheet snaps by touch/click and supports arrow keys', () => {
    function SheetExample() {
      const [snap, setSnap] = useState<BottomSheetSnap>('peek');
      return <BottomSheet title="Place details" snap={snap} onSnapChange={setSnap}>Details</BottomSheet>;
    }

    render(<SheetExample />);
    const handle = screen.getByRole('button', { name: 'Change sheet height, currently peek' });
    fireEvent.click(handle);
    expect(screen.getByRole('button', { name: 'Change sheet height, currently half' })).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Change sheet height, currently half' }));
    expect(screen.getByRole('button', { name: 'Change sheet height, currently full' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Change sheet height, currently full' }), { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: 'Change sheet height, currently half' })).toBeInTheDocument();
  });

});
