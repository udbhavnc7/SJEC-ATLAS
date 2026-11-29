import { describe, expect, it } from 'vitest';
import { parseVoiceIntent } from '../intentParser';

describe('Phase 5 (voice) — intent parser', () => {
  it('parses English navigation commands', () => {
    const intent = parseVoiceIntent('navigate to Lassi Cafe', 'en');
    expect(intent.type).toBe('navigate');
    expect(intent.query).toBe('lassi cafe');
    expect(intent.confidence).toBeGreaterThan(0.5);
  });

  it('parses English search commands', () => {
    const intent = parseVoiceIntent('where is room 3502', 'en');
    expect(intent.type).toBe('search');
    expect(intent.query).toBe('room 3502');
  });

  it('parses step control commands', () => {
    expect(parseVoiceIntent('next step', 'en').type).toBe('next_step');
    expect(parseVoiceIntent('go back', 'en').type).toBe('previous_step');
    expect(parseVoiceIntent('repeat', 'en').type).toBe('repeat_step');
    expect(parseVoiceIntent('stop', 'en').type).toBe('stop_navigation');
  });

  it('parses locate-me and help', () => {
    expect(parseVoiceIntent('where am i', 'en').type).toBe('locate_me');
    expect(parseVoiceIntent('help', 'en').type).toBe('help');
  });

  it('parses Hindi navigation commands', () => {
    const intent = parseVoiceIntent('lassi cafe jaana', 'hi');
    // "jaana" is a navigate keyword
    expect(intent.type).toBe('navigate');
  });

  it('returns unknown for empty input', () => {
    const intent = parseVoiceIntent('   ', 'en');
    expect(intent.type).toBe('unknown');
    expect(intent.confidence).toBe(0);
  });

  it('treats a bare place name as a low-confidence search', () => {
    const intent = parseVoiceIntent('prerana hall', 'en');
    expect(intent.type).toBe('search');
    expect(intent.query).toBe('prerana hall');
  });

  it('does not hallucinate for unparseable input', () => {
    const intent = parseVoiceIntent('the quick brown fox jumps over the lazy dog now', 'en');
    expect(intent.type).toBe('unknown');
  });
});
