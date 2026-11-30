import { describe, expect, it } from 'vitest';
import type { CampusPlace } from '@/types/atlas';
import type { RouteStep } from '@/types/navigation';
import { getDirectionLanguageInUse, translateRouteInstruction } from '@/engines/routing/directionTranslations';
import { getLocalizedPlaceAliases, getLocalizedPlaceInflection, getLocalizedPlaceName } from '../placeLocalization';
import { detectLocale, getInitialLocale, getLocaleSummary, translateMessage } from '../index';

describe('six-language UI and review-aware place copy', () => {
  it('detects all supported browser locales and honors saved preferences first', () => {
    expect(detectLocale('hi-IN')).toBe('hi');
    expect(detectLocale('kn-IN')).toBe('kn');
    expect(detectLocale('ml-IN')).toBe('ml');
    expect(detectLocale('tcy-IN')).toBe('tcy');
    expect(detectLocale('kok-IN')).toBe('kok');
    expect(getInitialLocale({ getItem: (key) => key === 'atlas.v2.locale' ? 'ml' : null }, 'hi-IN')).toBe('ml');
  });

  it('formats ICU messages, decodes JSX entities, and marks incomplete catalogs as fallback', () => {
    expect(translateMessage('en', 'Theme &amp; Appearance')).toBe('Theme & Appearance');
    expect(translateMessage('en', 'Mixed {language} and English; {count, plural, one {# catalogue message uses English fallback} other {# catalogue messages use English fallback}}.', { language: 'हिन्दी', count: 2 }))
      .toContain('2 catalogue messages use English fallback');
    expect(translateMessage('hi', 'Explore')).toBe('खोजें');
    expect(translateMessage('hi', 'Not a catalog phrase')).toBe('Not a catalog phrase');
    expect(translateMessage('tcy', 'Explore')).toBe('Explore');
    expect(getLocaleSummary('hi').fallbackCount).toBeGreaterThan(0);
    expect(getLocaleSummary('tcy').englishOnly).toBe(true);
  });

  it('uses localized place names and case slots only after native review', () => {
    const place = {
      id: 'test-place', name: 'Library', category: 'facility', contacts: [], hoursConfirmed: false,
      verification: { status: 'unverified', origin: 'sample_placeholder', source: 'unit test', updatedAt: '2026-11-30T00:00:00Z' },
      localization: {
        names: { kn: { text: 'ಗ್ರಂಥಾಲಯ', script: 'Kannada' } },
        aliases: { kn: ['ಪುಸ್ತಕಾಲಯ'] },
        inflections: { kn: { loc: 'ಗ್ರಂಥಾಲಯದಲ್ಲಿ' } },
        reviewStatus: { kn: 'native_reviewed' },
      },
    } as CampusPlace;
    expect(getLocalizedPlaceName(place, 'kn')).toBe('ಗ್ರಂಥಾಲಯ');
    expect(getLocalizedPlaceAliases(place, 'kn')).toEqual(['ಪುಸ್ತಕಾಲಯ']);
    expect(getLocalizedPlaceInflection(place, 'kn', 'loc')).toBe('ಗ್ರಂಥಾಲಯದಲ್ಲಿ');
    expect(getLocalizedPlaceName({ ...place, localization: { ...place.localization, reviewStatus: { kn: 'draft' } } }, 'kn')).toBe('Library');
  });

  it('routes Tulu and Konkani instruction requests to English until review', () => {
    const step: RouteStep = {
      index: 1, fromNodeId: 'start', toNodeId: 'end',
      instruction: 'Enter the Administrative Block and walk toward the upper staircase.',
      instructionKey: 'admin_enter_upper_staircase', connectionType: 'outdoor_path', distanceMeters: 0,
      environment: 'outdoor',
    };
    expect(getDirectionLanguageInUse('tcy')).toBe('en');
    expect(getDirectionLanguageInUse('kok')).toBe('en');
    expect(translateRouteInstruction(step, 'tcy')).toBe(translateRouteInstruction(step, 'en'));
    expect(translateRouteInstruction(step, 'kok')).toBe(translateRouteInstruction(step, 'en'));
  });
});
