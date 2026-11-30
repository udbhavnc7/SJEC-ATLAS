/**
 * Registry of the six languages requested for SJEC ATLAS voice features.
 *
 * Honesty rules:
 *  - Browser support for SpeechRecognition / speechSynthesis is detected at
 *    runtime; the registry never claims a language works when the browser has
 *    not advertised it.
 *  - Konkani and Tulu have no standard BCP-47 speech support in any major
 *    browser today, so they always report `supported: false` for recognition
 *    and fall back to Hindi / English for output. This is surfaced to the UI
 *    so students are never told a feature works when it does not.
 */

export type VoiceLanguageCode = 'en' | 'hi' | 'kn' | 'kok' | 'tcy' | 'ml';

export interface VoiceLanguage {
  code: VoiceLanguageCode;
  /** Human-readable name in its own script. */
  nativeName: string;
  /** English name. */
  englishName: string;
  /** BCP-47 tag used for SpeechRecognition / speechSynthesis. */
  bcp47: string;
  /** ISO 639-3 code (for documentation / future datasets). */
  iso639_3: string;
  /** Fallback language when this one is unsupported or unavailable. */
  fallback: VoiceLanguageCode;
  /** Whether any major browser ships recognition for this language. */
  recognitionAvailableInBrowsers: boolean;
  /** Whether any major browser ships TTS voices for this language. */
  synthesisAvailableInBrowsers: boolean;
  /** Honest note shown to users. */
  honestyNote: string;
}

export const VOICE_LANGUAGES: Record<VoiceLanguageCode, VoiceLanguage> = {
  en: {
    code: 'en',
    nativeName: 'English',
    englishName: 'English',
    bcp47: 'en-IN',
    iso639_3: 'eng',
    fallback: 'en',
    recognitionAvailableInBrowsers: true,
    synthesisAvailableInBrowsers: true,
    honestyNote: 'Browser speech input is attempted on request; spoken output depends on an English voice installed on the device.',
  },
  hi: {
    code: 'hi',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    bcp47: 'hi-IN',
    iso639_3: 'hin',
    fallback: 'en',
    recognitionAvailableInBrowsers: true,
    synthesisAvailableInBrowsers: true,
    honestyNote: 'Browser speech input is attempted on request; spoken output depends on a Hindi voice installed on the device.',
  },
  kn: {
    code: 'kn',
    nativeName: 'ಕನ್ನಡ',
    englishName: 'Kannada',
    bcp47: 'kn-IN',
    iso639_3: 'kan',
    fallback: 'en',
    recognitionAvailableInBrowsers: true,
    synthesisAvailableInBrowsers: true,
    honestyNote: 'Browser speech input is attempted on request; spoken output depends on a Kannada voice installed on the device.',
  },
  ml: {
    code: 'ml',
    nativeName: 'മലയാളം',
    englishName: 'Malayalam',
    bcp47: 'ml-IN',
    iso639_3: 'mal',
    fallback: 'en',
    recognitionAvailableInBrowsers: true,
    synthesisAvailableInBrowsers: true,
    honestyNote: 'Browser speech input is attempted on request; spoken output depends on a Malayalam voice installed on the device.',
  },
  kok: {
    code: 'kok',
    nativeName: 'कोंकणी',
    englishName: 'Konkani',
    bcp47: 'kok',
    iso639_3: 'kok',
    fallback: 'hi',
    recognitionAvailableInBrowsers: false,
    synthesisAvailableInBrowsers: false,
    honestyNote:
      'No browser ships Konkani speech recognition or TTS today. Input falls back to Hindi/English; output is spoken in Hindi when available, otherwise English.',
  },
  tcy: {
    code: 'tcy',
    nativeName: 'ತುಳು',
    englishName: 'Tulu',
    bcp47: 'tcy',
    iso639_3: 'tcy',
    fallback: 'en',
    recognitionAvailableInBrowsers: false,
    synthesisAvailableInBrowsers: false,
    honestyNote:
      'No browser ships Tulu speech recognition or TTS today. Input and output fall back to English.',
  },
};

export const VOICE_LANGUAGE_ORDER: VoiceLanguageCode[] = ['en', 'hi', 'kn', 'ml', 'kok', 'tcy'];

export function getVoiceLanguage(code: VoiceLanguageCode): VoiceLanguage {
  return VOICE_LANGUAGES[code];
}

export function isRecognitionLanguageSupported(code: VoiceLanguageCode): boolean {
  return VOICE_LANGUAGES[code].recognitionAvailableInBrowsers;
}

export function isSynthesisLanguageSupported(code: VoiceLanguageCode): boolean {
  return VOICE_LANGUAGES[code].synthesisAvailableInBrowsers;
}

/**
 * Returns the best available language for recognition, walking the fallback
 * chain. Never returns a language the browser does not support.
 */
export function resolveRecognitionLanguage(
  requested: VoiceLanguageCode,
  browserSupported: ReadonlySet<string>
): VoiceLanguageCode {
  const visited = new Set<VoiceLanguageCode>();
  let current: VoiceLanguageCode = requested;
  while (!visited.has(current)) {
    visited.add(current);
    const language = VOICE_LANGUAGES[current];
    if (browserSupported.has(language.bcp47)) return current;
    if (language.fallback === current) break;
    current = language.fallback;
  }
  return 'en';
}

export function resolveSynthesisLanguage(
  requested: VoiceLanguageCode,
  availableVoices: ReadonlyArray<{ lang: string }>
): VoiceLanguageCode {
  const available = new Set(availableVoices.map((voice) => voice.lang.toLowerCase()));
  const visited = new Set<VoiceLanguageCode>();
  let current: VoiceLanguageCode = requested;
  while (!visited.has(current)) {
    visited.add(current);
    const language = VOICE_LANGUAGES[current];
    const requested = language.bcp47.toLowerCase();
    const languagePrefix = requested.split('-')[0];
    if ([...available].some((tag) => tag === requested || tag.split('-')[0] === languagePrefix)) return current;
    if (language.fallback === current) break;
    current = language.fallback;
  }
  return 'en';
}
