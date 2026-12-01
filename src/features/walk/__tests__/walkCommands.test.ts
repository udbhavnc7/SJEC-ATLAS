import { describe, expect, it } from 'vitest';
import { parseNlu } from '@/engines/voice/nlu';
import { walkActionFromNlu } from '../walkCommands';

describe('walk voice commands', () => {
  it.each([
    ['next', { type: 'confirm' }],
    ['next step', { type: 'confirm' }],
    ['yes', { type: 'confirm' }],
    ['repeat that', { type: 'repeat' }],
    ['back', { type: 'back' }],
    ['slow down', { type: 'slower' }],
    ['speak faster', { type: 'faster' }],
    ['where am i', { type: 'where_am_i' }],
    ['i am lost', { type: 'lost' }],
    ['stop', { type: 'stop' }],
    ['help', { type: 'help' }],
  ] as const)('maps "%s" to %o', (utterance, action) => {
    const result = parseNlu(utterance, 'en');
    expect(walkActionFromNlu(result)).toEqual(action);
  });

  it('maps a mid-route language change to the target voice language', () => {
    const result = parseNlu('switch to Kannada', 'en');
    expect(result.intent).toBe('change_language');
    expect(walkActionFromNlu(result)).toEqual({ type: 'change_language', language: 'kn' });
  });

  it('does not treat route-planning intents as walk commands', () => {
    const result = parseNlu('Take me to Sanjosh Hall', 'en');
    expect(walkActionFromNlu(result)).toEqual({ type: 'unknown', reason: 'not_a_walk_command' });
  });

  it('returns an explicit unknown action for an empty transcript', () => {
    const result = parseNlu('', 'en');
    expect(walkActionFromNlu(result)).toEqual({ type: 'unknown', reason: 'unknown_intent' });
  });
});
