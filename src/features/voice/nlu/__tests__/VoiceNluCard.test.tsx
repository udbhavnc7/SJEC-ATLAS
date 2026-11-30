import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { applyNluResult, createDialogueState, parseNlu } from '@/engines/voice/nlu';
import { VoiceNluCard } from '../VoiceNluCard';

function renderResult(text: string) {
  const result = parseNlu(text, 'en');
  const turn = applyNluResult(createDialogueState('en'), result);
  const handlers = {
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
    onSelectCandidate: vi.fn(),
    onSelectSlot: vi.fn(),
    onReport: vi.fn(),
    onDismiss: vi.fn(),
  };
  const view = render(
    <VoiceNluCard
      state={turn.state}
      actions={turn.actions}
      reported={false}
      {...handlers}
    />
  );
  return { ...handlers, ...view, result, turn };
}

describe('WO-09 voice NLU card', () => {
  it('shows the canonical route and asks before starting', () => {
    const { onConfirm, onCancel, onReport } = renderResult(
      'Take me from the Admin Block main entrance to Sanjosh Hall'
    );
    expect(screen.getByText('Directions')).toBeInTheDocument();
    expect(screen.getByText('Administrative Block')).toBeInTheDocument();
    expect(screen.getByText('Sanjosh Hall')).toBeInTheDocument();
    expect(screen.getByText(/Shall I start\?/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Start Navigation/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /Report a wrong phrase/i }));
    expect(onReport).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('renders canonical disambiguation choices without duplicates', () => {
    const { onSelectCandidate } = renderResult('hall');
    const buttons = screen.getAllByRole('button').filter((button) =>
      button.textContent && button.textContent !== 'Cancel' && button.textContent !== 'Report a wrong phrase'
    );
    const labels = buttons.map((button) => button.textContent);
    expect(labels).toContain('Fr Fred Memorial Hall');
    expect(labels).toContain('Kalam Auditorium');
    expect(labels).toContain('Spoorthi Conference Hall');
    expect(labels.filter((label) => label === 'Fr Fred Memorial Hall')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Fr Fred Memorial Hall' }));
    expect(onSelectCandidate).toHaveBeenCalledWith('place:plc-frfred-hall');
  });

  it('offers canonical touch chips when the origin is missing', () => {
    const { onSelectSlot } = renderResult('Take me to Sanjosh Hall');
    expect(screen.getByText(/Where are you starting from\?/)).toBeInTheDocument();
    const chip = screen.getByRole('button', { name: 'Central Library' });
    fireEvent.click(chip);
    expect(onSelectSlot).toHaveBeenCalledWith(
      'origin',
      expect.objectContaining({ id: 'place:plc-central-library', routeNodeId: 'node-library-main-ent' })
    );
  });
});
