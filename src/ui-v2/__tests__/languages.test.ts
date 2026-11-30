import { beforeEach, describe, expect, it } from 'vitest';
import {
  getOnboardingPreferences,
  getUiLanguage,
  ONBOARDING_PREFERENCES_KEY,
  preloadUiLanguageFont,
  savePreferredLanguage,
  UI_LANGUAGES,
} from '../languages';

describe('UI V2 language typography', () => {
  beforeEach(() => {
    document.head.querySelectorAll('link[data-atlas-v2-font-preload]').forEach((link) => link.remove());
  });

  it('provides all six app language choices with Tulu and Konkani mapped to Kannada script', () => {
    expect(UI_LANGUAGES.map(({ code }) => code)).toEqual(['en', 'hi', 'kn', 'tcy', 'kok', 'ml']);
    expect(getUiLanguage('tcy').script).toBe('kannada');
    expect(getUiLanguage('kok').script).toBe('kannada');
    expect(getUiLanguage('unknown').code).toBe('en');
    expect(getUiLanguage('tcy').specimenNote).toContain('not been supplied');
    expect(getUiLanguage('kok').specimenNote).toContain('not been supplied');
  });

  it('keeps one preload link and updates it to the active language subset', () => {
    preloadUiLanguageFont(getUiLanguage('en'));
    expect(document.head.querySelectorAll('link[data-atlas-v2-font-preload]')).toHaveLength(1);
    expect(document.head.querySelector('link[data-atlas-v2-font-preload]')).toHaveAttribute('data-atlas-v2-font-preload', 'en');

    preloadUiLanguageFont(getUiLanguage('ml'));
    expect(document.head.querySelectorAll('link[data-atlas-v2-font-preload]')).toHaveLength(1);
    expect(document.head.querySelector('link[data-atlas-v2-font-preload]')).toHaveAttribute('data-atlas-v2-font-preload', 'ml');
  });

  it('stores the preferred language and keeps unreviewed Tulu and Konkani directions on English', () => {
    expect(getOnboardingPreferences()).toEqual({ complete: false, preferredLanguage: 'en' });

    savePreferredLanguage('hi', true);
    expect(getOnboardingPreferences()).toEqual({ complete: true, preferredLanguage: 'hi' });
    expect(localStorage.getItem('atlas-directions-language')).toBe('hi');

    savePreferredLanguage('tcy');
    expect(getOnboardingPreferences()).toEqual({ complete: true, preferredLanguage: 'tcy' });
    expect(localStorage.getItem('atlas-directions-language')).toBe('en');
    expect(localStorage.getItem(ONBOARDING_PREFERENCES_KEY)).not.toBeNull();
  });
});
