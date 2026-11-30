import { describe, expect, it } from 'vitest';
import {
  answerConfirmation,
  applyNluResult,
  clearDialogueSlot,
  createDialogueState,
  resetDialogue,
  selectDialogueCandidate,
  setDialogueNode,
} from '../dialogue';
import { parseNlu } from '../parser';

const adminOrigin = {
  entryId: 'building:bld-admin',
  nodeId: 'node-admin-main-ent',
  label: 'Administrative Block',
};

describe('WO-09 dialogue manager', () => {
  it('asks for confirmation for a high-confidence compound route', () => {
    const result = parseNlu('Take me from the Admin Block main entrance to Sanjosh Hall', 'en');
    const turn = applyNluResult(createDialogueState('en'), result);
    expect(turn.state.phase).toBe('awaiting_confirmation');
    expect(turn.state.pending).toMatchObject({
      origin: { nodeId: 'node-admin-main-ent' },
      destination: { nodeId: 'node-admin-sanjosh-hall' },
    });
    expect(turn.actions[0]).toMatchObject({
      type: 'confirm',
      fromNodeId: 'node-admin-main-ent',
      toNodeId: 'node-admin-sanjosh-hall',
    });
  });

  it('starts navigation only after Yes', () => {
    const result = parseNlu('Take me from the Admin Block main entrance to Sanjosh Hall', 'en');
    const ready = applyNluResult(createDialogueState('en'), result);
    const started = answerConfirmation(ready.state, true);
    expect(started.state.phase).toBe('active');
    expect(started.actions[0]).toMatchObject({
      type: 'navigate',
      fromNodeId: 'node-admin-main-ent',
      toNodeId: 'node-admin-sanjosh-hall',
    });
  });

  it('cancels without creating a route on No', () => {
    const result = parseNlu('Take me from the Admin Block main entrance to Sanjosh Hall', 'en');
    const ready = applyNluResult(createDialogueState('en'), result);
    const cancelled = answerConfirmation(ready.state, false);
    expect(cancelled.state.phase).toBe('idle');
    expect(cancelled.actions).toEqual([{ type: 'cancelled' }]);
  });

  it('asks for origin when only a destination is known', () => {
    const turn = applyNluResult(createDialogueState('en'), parseNlu('Take me to Sanjosh Hall', 'en'));
    expect(turn.state.phase).toBe('awaiting_origin');
    expect(turn.actions[0]).toMatchObject({
      type: 'ask_origin',
      destination: { nodeId: 'node-admin-sanjosh-hall' },
    });
  });

  it('asks for destination when only an origin is known', () => {
    const turn = applyNluResult(createDialogueState('en'), parseNlu('I am near the Central Library', 'en'));
    expect(turn.state.phase).toBe('awaiting_destination');
    expect(turn.actions[0]).toMatchObject({
      type: 'ask_destination',
      origin: { nodeId: 'node-library-main-ent' },
    });
  });

  it('confirms medium-confidence compound routes instead of starting them', () => {
    const turn = applyNluResult(
      createDialogueState('kn'),
      parseNlu('ಕಲಾಮ್ ಆಡಿಟೋರಿಯಂನಿಂದ ಸಂಜೋಶ್ ಹಾಲ್‌ಗೆ ದಾರಿ ತೋರಿಸಿ', 'kn')
    );
    expect(turn.state.phase).toBe('awaiting_confirmation');
    expect(turn.actions[0]?.type).toBe('confirm');
  });

  it('falls back to search instead of previewing a low-confidence route', () => {
    const base = parseNlu('Take me from the Admin Block main entrance to Sanjosh Hall', 'en');
    const turn = applyNluResult(createDialogueState('en'), {
      ...base,
      band: 'low',
      confidence: 0.5,
    });
    expect(turn.state.phase).toBe('idle');
    expect(turn.actions.some((action) => action.type === 'confirm')).toBe(false);
    expect(turn.actions[0]).toMatchObject({
      type: 'search',
      query: 'take me from the admin block main entrance to sanjosh hall',
    });
  });

  it('disambiguates an ambiguous destination and then confirms', () => {
    const withOrigin = setDialogueNode(createDialogueState('en'), 'origin', adminOrigin);
    expect(withOrigin.state.phase).toBe('awaiting_destination');
    const ambiguous = applyNluResult(withOrigin.state, parseNlu('hall', 'en'));
    expect(ambiguous.state.phase).toBe('awaiting_disambiguation');
    expect(ambiguous.state.candidates.length).toBeGreaterThan(1);

    const choice = ambiguous.state.candidates[0]!;
    const selected = selectDialogueCandidate(ambiguous.state, choice.entry.id);
    expect(selected.state.phase).toBe('awaiting_confirmation');
    expect(selected.actions[0]?.type).toBe('confirm');
  });

  it('falls back to search when nothing canonical matched', () => {
    const turn = applyNluResult(createDialogueState('en'), parseNlu('Take me to Atlantis', 'en'));
    expect(turn.state.phase).toBe('idle');
    expect(turn.actions[0]).toMatchObject({ type: 'search', query: 'take me to atlantis' });
  });

  it('passes commands through without changing a pending route', () => {
    const ready = applyNluResult(
      createDialogueState('en'),
      parseNlu('Take me from the Admin Block main entrance to Sanjosh Hall', 'en')
    );
    const command = applyNluResult(ready.state, parseNlu('Repeat that', 'en'));
    expect(command.actions).toEqual([{ type: 'command', intent: 'repeat' }]);
    expect(command.state.phase).toBe('awaiting_confirmation');
  });

  it('changes language when asked', () => {
    const turn = applyNluResult(createDialogueState('en'), parseNlu('Switch to Malayalam', 'en'));
    expect(turn.actions).toEqual([{ type: 'change_language', language: 'ml' }]);
    expect(turn.state.language).toBe('ml');
  });

  it('sets both slots from touch selection without inventing a route', () => {
    const origin = setDialogueNode(createDialogueState('en'), 'origin', adminOrigin);
    const destination = setDialogueNode(origin.state, 'destination', {
      entryId: 'place:plc-sanjosh-hall',
      nodeId: 'node-admin-sanjosh-hall',
      label: 'Sanjosh Hall',
    });
    expect(destination.state.phase).toBe('awaiting_confirmation');
    expect(destination.actions[0]).toMatchObject({
      type: 'confirm',
      fromNodeId: 'node-admin-main-ent',
      toNodeId: 'node-admin-sanjosh-hall',
    });
  });

  it('resets to idle but keeps the last origin, and can clear a slot', () => {
    const origin = setDialogueNode(createDialogueState('en'), 'origin', adminOrigin);
    const reset = resetDialogue('en', origin.state);
    expect(reset.phase).toBe('idle');
    expect(reset.origin).toMatchObject({ nodeId: 'node-admin-main-ent' });

    const cleared = clearDialogueSlot(reset, 'origin');
    expect(cleared.origin).toBeUndefined();
    expect(cleared.phase).toBe('idle');
  });
});
