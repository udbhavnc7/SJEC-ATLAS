import { describe, expect, it } from 'vitest';
import {
  VOICE_LANGUAGES,
  VOICE_LANGUAGE_ORDER,
  isRecognitionLanguageSupported,
  isSynthesisLanguageSupported,
  resolveRecognitionLanguage,
  resolveSynthesisLanguage,
} from '../languageRegistry';

describe('Phase 5 (voice) — language registry', () => {
  it('covers all six requested languages', () => {
    expect(VOICE_LANGUAGE_ORDER).toEqual(['en', 'hi', 'kn', 'ml', 'kok', 'tcy']);
    for (const code of VOICE_LANGUAGE_ORDER) {
      expect(VOICE_LANGUAGES[code]).toBeDefined();
      expect(VOICE_LANGUAGES[code].bcp47).toBeTruthy();
      expect(VOICE_LANGUAGES[code].honestyNote.length).toBeGreaterThan(20);
    }
  });

  it('is honest about Konkani and Tulu having no browser speech support', () => {
    expect(isRecognitionLanguageSupported('kok')).toBe(false);
    expect(isRecognitionLanguageSupported('tcy')).toBe(false);
    expect(isSynthesisLanguageSupported('kok')).toBe(false);
    expect(isSynthesisLanguageSupported('tcy')).toBe(false);
  });

  it('reports English, Hindi, Kannada, and Malayalam as browser candidates', () => {
    for (const code of ['en', 'hi', 'kn', 'ml'] as const) {
      expect(isRecognitionLanguageSupported(code)).toBe(true);
      expect(isSynthesisLanguageSupported(code)).toBe(true);
    }
  });

  it('falls back to a supported language for unsupported ones', () => {
    const supported = new Set(['en-IN', 'hi-IN']);
    expect(resolveRecognitionLanguage('kok', supported)).toBe('hi');
    expect(resolveRecognitionLanguage('tcy', supported)).toBe('en');
    expect(resolveRecognitionLanguage('en', supported)).toBe('en');
  });

  it('resolves synthesis language from available voices', () => {
    const voices = [{ lang: 'en-IN' }, { lang: 'hi-IN' }];
    expect(resolveSynthesisLanguage('kok', voices)).toBe('hi');
    expect(resolveSynthesisLanguage('tcy', voices)).toBe('en');
    expect(resolveSynthesisLanguage('ml', voices)).toBe('en');
  });
});
