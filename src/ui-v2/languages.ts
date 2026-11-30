import latinFontUrl from '@fontsource-variable/noto-sans/files/noto-sans-latin-wght-normal.woff2?url';
import devanagariFontUrl from '@fontsource-variable/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-wght-normal.woff2?url';
import kannadaFontUrl from '@fontsource-variable/noto-sans-kannada/files/noto-sans-kannada-kannada-wght-normal.woff2?url';
import malayalamFontUrl from '@fontsource-variable/noto-sans-malayalam/files/noto-sans-malayalam-malayalam-wght-normal.woff2?url';

export type UiLanguageCode = 'en' | 'hi' | 'kn' | 'tcy' | 'kok' | 'ml';
export type UiScript = 'latin' | 'devanagari' | 'kannada' | 'malayalam';
export const ONBOARDING_PREFERENCES_KEY = 'atlas.v2.onboarding';
export const UI_LOCALE_STORAGE_KEY = 'atlas.v2.locale';

export type LanguageTier = 'stable' | 'beta';
export type CatalogueStatus = 'stable' | 'draft' | 'not_started';

export interface OnboardingPreferences {
  complete: boolean;
  preferredLanguage: UiLanguageCode;
}

export interface UiLanguage {
  code: UiLanguageCode;
  nativeName: string;
  script: UiScript;
  tier: LanguageTier;
  catalogueStatus: CatalogueStatus;
  fontFamily: string;
  fontUrl: string;
  specimen: string;
  specimenNote?: string;
}

const repeatSpecimen = (line: string) => Array.from({ length: 3 }, () => line).join(' ');

export const UI_LANGUAGES: readonly UiLanguage[] = [
  {
    code: 'en',
    nativeName: 'English',
    script: 'latin',
    tier: 'stable',
    catalogueStatus: 'stable',
    fontFamily: 'Noto Sans Variable',
    fontUrl: latinFontUrl,
    specimen: repeatSpecimen('This sample checks text wrapping, line spacing, and comfortable reading at narrow widths.'),
  },
  {
    code: 'hi',
    nativeName: 'हिन्दी',
    script: 'devanagari',
    tier: 'beta',
    catalogueStatus: 'draft',
    fontFamily: 'Noto Sans Devanagari Variable',
    fontUrl: devanagariFontUrl,
    specimen: repeatSpecimen('यह नमूना केवल अक्षर आकार, पंक्ति-विराम और पढ़ने की सुविधा जाँचने के लिए है।'),
  },
  {
    code: 'kn',
    nativeName: 'ಕನ್ನಡ',
    script: 'kannada',
    tier: 'beta',
    catalogueStatus: 'draft',
    fontFamily: 'Noto Sans Kannada Variable',
    fontUrl: kannadaFontUrl,
    specimen: repeatSpecimen('ಈ ಮಾದರಿ ಅಕ್ಷರಗಳ ರೂಪ, ಸಾಲು ಮುರಿತ ಮತ್ತು ಓದುವ ಆರಾಮವನ್ನು ಪರೀಕ್ಷಿಸಲು ಮಾತ್ರ.'),
  },
  {
    code: 'tcy',
    nativeName: 'ತುಳು',
    script: 'kannada',
    tier: 'beta',
    catalogueStatus: 'not_started',
    fontFamily: 'Noto Sans Kannada Variable',
    fontUrl: kannadaFontUrl,
    specimen: repeatSpecimen('ತುಳು ಲಿಪಿ ಮಾದರಿ ಪರೀಕ್ಷೆ ಮತ್ತು ಪಠ್ಯ ವಿನ್ಯಾಸ ಪರಿಶೀಲನೆ.'),
    specimenNote: 'Script shaping specimen only; native-reviewed Tulu interface text has not been supplied.',
  },
  {
    code: 'kok',
    nativeName: 'ಕೊಂಕಣಿ',
    script: 'kannada',
    tier: 'beta',
    catalogueStatus: 'not_started',
    fontFamily: 'Noto Sans Kannada Variable',
    fontUrl: kannadaFontUrl,
    specimen: repeatSpecimen('ಕೊಂಕಣಿ ಲಿಪಿ ಮಾದರಿ ಪರೀಕ್ಷೆ ಮತ್ತು ಪಠ್ಯ ವಿನ್ಯಾಸ ಪರಿಶೀಲನೆ.'),
    specimenNote: 'Script shaping specimen only; native-reviewed Konkani interface text has not been supplied.',
  },
  {
    code: 'ml',
    nativeName: 'മലയാളം',
    script: 'malayalam',
    tier: 'beta',
    catalogueStatus: 'draft',
    fontFamily: 'Noto Sans Malayalam Variable',
    fontUrl: malayalamFontUrl,
    specimen: repeatSpecimen('ഈ മാതൃക അക്ഷരങ്ങളുടെ രൂപവും വരി വിഭജനവും വായനാസൗകര്യവും പരിശോധിക്കാൻ മാത്രമാണ്.'),
  },
] as const;

export function getUiLanguage(code: string | null | undefined): UiLanguage {
  return UI_LANGUAGES.find((language) => language.code === code) ?? UI_LANGUAGES[0];
}

export function getOnboardingPreferences(): OnboardingPreferences {
  const fallback: OnboardingPreferences = { complete: false, preferredLanguage: 'en' };
  try {
    const raw = window.localStorage.getItem(ONBOARDING_PREFERENCES_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const value = parsed as Partial<OnboardingPreferences>;
    return {
      complete: value.complete === true,
      preferredLanguage: UI_LANGUAGES.some((language) => language.code === value.preferredLanguage)
        ? value.preferredLanguage as UiLanguageCode
        : 'en',
    };
  } catch {
    return fallback;
  }
}

export function savePreferredLanguage(code: UiLanguageCode, complete?: boolean): void {
  const current = getOnboardingPreferences();
  try {
    window.localStorage.setItem(ONBOARDING_PREFERENCES_KEY, JSON.stringify({
      complete: complete ?? current.complete,
      preferredLanguage: code,
    } satisfies OnboardingPreferences));
    // Until native-reviewed Tulu and Konkani instructions are available, use English for routing.
    window.localStorage.setItem('atlas-directions-language', code === 'tcy' || code === 'kok' ? 'en' : code);
  } catch {
    // The preference is optional; the default language remains English when storage is unavailable.
  }
}

/** Keep exactly one font preload in the document and point it at the active script subset. */
export function preloadUiLanguageFont(language: UiLanguage): () => void {
  const current = document.head.querySelector<HTMLLinkElement>('link[data-atlas-v2-font-preload]');
  const link = current ?? document.createElement('link');
  link.rel = 'preload';
  link.as = 'font';
  link.type = 'font/woff2';
  link.crossOrigin = 'anonymous';
  link.href = language.fontUrl;
  link.dataset.atlasV2FontPreload = language.code;
  if (!current) document.head.appendChild(link);

  return () => {
    if (link.dataset.atlasV2FontPreload === language.code) link.remove();
  };
}
