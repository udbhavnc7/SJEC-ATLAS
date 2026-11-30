import type { VoiceLanguageCode } from '../languageRegistry';
import { hasIndicScript } from './transliteration';

export interface NormalizedText {
  text: string;
  tokens: string[];
}

const FILLERS: Record<string, ReadonlySet<string>> = {
  en: new Set(['please', 'kindly', 'um', 'uh', 'er', 'erm', 'hmm', 'hey', 'just']),
  hi: new Set([
    'कृपया', 'कृपा', 'ज़रा', 'जरा', 'अरे', 'उम', 'अं', 'हम्म',
    'kripya', 'kripaya', 'zara', 'jara', 'are', 'um', 'hmm',
  ]),
  kn: new Set([
    'ದಯವಿಟ್ಟು', 'ಸ್ವಲ್ಪ', 'ಅಯ್ಯೋ', 'ಉಮ್', 'ಹಮ್',
    'dayavittu', 'swalpa', 'ayyo', 'um', 'hmm',
  ]),
  ml: new Set([
    'ദയവായി', 'അൽപ്പം', 'അല്പം', 'അയ്യോ', 'ഉം', 'ഹ്മ്മ്',
    'dayavayi', 'alpam', 'ayyo', 'um', 'hmm',
  ]),
  tcy: new Set(),
  kok: new Set(),
};

const ENGLISH_DIGITS: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9,
};

const HINDI_DIGITS: Record<string, number> = {
  शून्य: 0, ज़ीरो: 0, जीरो: 0, एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5,
  छह: 6, छः: 6, सात: 7, आठ: 8, नौ: 9,
  shunya: 0, sifar: 0, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, panch: 5,
  paanch: 5, chhah: 6, chhe: 6, saat: 7, aath: 8, nau: 9,
};

const KANNADA_DIGITS: Record<string, number> = {
  ಸೊನ್ನೆ: 0, ಶೂನ್ಯ: 0, ಒಂದು: 1, ಎರಡು: 2, ಮೂರು: 3, ನಾಲ್ಕು: 4, ಐದು: 5,
  ಆರು: 6, ಏಳು: 7, ಎಂಟು: 8, ಒಂಬತ್ತು: 9,
  sonne: 0, ondu: 1, eradu: 2, mooru: 3, naalku: 4, aidu: 5,
  elu: 7, entu: 8, ombattu: 9,
};

const MALAYALAM_DIGITS: Record<string, number> = {
  പൂജ്യം: 0, ശൂന്യം: 0, ഒന്ന്: 1, രണ്ട്: 2, മൂന്ന്: 3, നാല്: 4, അഞ്ച്: 5,
  ആറ്: 6, ഏഴ്: 7, എട്ട്: 8, ഒമ്പത്: 9,
  poojyam: 0, onnu: 1, randu: 2, moonnu: 3, naalu: 4, anju: 5,
  ezhu: 7, ettu: 8, ombadhu: 9,
};

const DIGIT_WORDS_BY_LANGUAGE: Record<VoiceLanguageCode, Record<string, number>> = {
  en: ENGLISH_DIGITS,
  hi: { ...ENGLISH_DIGITS, ...HINDI_DIGITS },
  kn: { ...ENGLISH_DIGITS, ...KANNADA_DIGITS },
  ml: { ...ENGLISH_DIGITS, ...MALAYALAM_DIGITS },
  tcy: { ...ENGLISH_DIGITS, ...KANNADA_DIGITS },
  kok: { ...ENGLISH_DIGITS, ...HINDI_DIGITS },
};

const ENGLISH_TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

/**
 * Roman numerals are common in canonical block names (AB-I, AB-II, AB-III).
 * Only fold them directly after a block marker so the English pronoun “I” in
 * “I am at …” is never turned into a number.
 */
const BLOCK_MARKERS = new Set(['ab', 'block', 'एबी', 'ब्लॉक', 'ಎಬಿ', 'ಬ್ಲಾಕ್', 'എബി', 'ബ്ലോക്ക്']);
const ROMAN_NUMERALS: Record<string, number> = {
  i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10,
};

function foldRomanNumerals(tokens: string[]): string[] {
  return tokens.map((token, index) => {
    const previous = tokens[index - 1];
    if (!previous || !BLOCK_MARKERS.has(previous)) return token;
    const value = ROMAN_NUMERALS[token];
    return value === undefined ? token : String(value);
  });
}

const NATIVE_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  '೦': '0', '೧': '1', '೨': '2', '೩': '3', '೪': '4', '೫': '5', '೬': '6', '೭': '7', '೮': '8', '೯': '9',
  '൦': '0', '൧': '1', '൨': '2', '൩': '3', '൪': '4', '൫': '5', '൬': '6', '൭': '7', '൮': '8', '൯': '9',
};

const ASR_SUBSTITUTIONS: Array<{ pattern: RegExp; replacement: string }> = [
  { pattern: /\bsan\s+josh\b/gu, replacement: 'sanjosh' },
  { pattern: /\bsan\s+jose\b/gu, replacement: 'sanjosh' },
  { pattern: /\bwhere\s+s\b/gu, replacement: 'where is' },
  { pattern: /\bi\s+am\b/gu, replacement: 'i am' },
  { pattern: /\badmin\s+block\b/gu, replacement: 'admin block' },
];

const ATTACHED_CASE_SUFFIXES: Partial<Record<VoiceLanguageCode, string[]>> = {
  kn: ['ನಿಂದ', 'ದಿಂದ', 'ಿಂದ', 'ಿಗೆ', 'ಗೂ', 'ಗೆ', 'ನಲ್ಲಿ', 'ಲ್ಲಿ'],
  ml: ['ിലേക്ക്', 'ഇലേക്ക്', 'ലേക്ക്', 'നിന്ന്', 'വരെ', 'ിന്', 'ഇന്', 'ിൽ', 'ഇൽ'],
};

/**
 * Words that merely end in the letters of a case suffix must not be split.
 * Example: ಬಗ್ಗೆ (“about”) ends in ಗೆ but is a postposition, not a dative form.
 */
const KANNADA_UNSPLITTABLE = new Set([
  'ಬಗ್ಗೆ', 'ಒಳಗೆ', 'ಹೊರಗೆ', 'ಮೇಲೆ', 'ಕೆಳಗೆ', 'ಮುಂದೆ', 'ಹಿಂದೆ',
  'ಇಲ್ಲಿ', 'ಎಲ್ಲಿ', 'ಅಲ್ಲಿ', 'ಇಲ್ಲಿಂದ', 'ಎಲ್ಲಿಂದ', 'ನಂತರ', 'ಮತ್ತೆ',
]);

/**
 * Malayalam words ending in anusvara take a sandhi “ത്തി” before case
 * endings (ഓഡിറ്റോറിയം + ഇലേക്ക് → ഓഡിറ്റോറിയത്തിലേക്ക്). Reverse it so the
 * lexicon sees the citation form plus a separate suffix token.
 */
function splitMalayalamSandhi(value: string): string {
  return value
    .replace(/ത്തിലേക്ക്(?=\s|$)/gu, 'ം ലേക്ക്')
    .replace(/ത്തിൽ(?=\s|$)/gu, 'ം ഇൽ');
}


function foldNativeDigits(value: string): string {
  return [...value].map((char) => NATIVE_DIGITS[char] ?? char).join('');
}

function stripFillers(tokens: string[], language: VoiceLanguageCode): string[] {
  const fillers = FILLERS[language] ?? FILLERS.en;
  const kept = tokens.filter((token) => !fillers.has(token));
  return kept.length ? kept : tokens;
}

function splitAttachedSuffixes(tokens: string[], language: VoiceLanguageCode): string[] {
  const suffixes = ATTACHED_CASE_SUFFIXES[language];
  if (!suffixes) return tokens;
  const longestFirst = [...suffixes].sort((a, b) => b.length - a.length);
  const output: string[] = [];
  for (const token of tokens) {
    if (language === 'kn' && KANNADA_UNSPLITTABLE.has(token)) {
      output.push(token);
      continue;
    }
    let split = false;
    for (const suffix of longestFirst) {
      if (token.length > suffix.length + 1 && token.endsWith(suffix)) {
        output.push(token.slice(0, token.length - suffix.length), suffix);
        split = true;
        break;
      }
    }
    if (!split) output.push(token);
  }
  return output;
}


function convertNumbers(tokens: string[], language: VoiceLanguageCode): string[] {
  const digits = DIGIT_WORDS_BY_LANGUAGE[language] ?? ENGLISH_DIGITS;
  const output: string[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    const tens = ENGLISH_TENS[token];
    if (tens !== undefined) {
      const next = tokens[index + 1];
      const unit = next !== undefined ? digits[next] : undefined;
      if (unit !== undefined && unit >= 1 && unit <= 9) {
        output.push(String(tens + unit));
        index += 1;
        continue;
      }
      output.push(String(tens));
      continue;
    }
    const digit = digits[token];
    output.push(digit === undefined ? token : String(digit));
  }

  // Join adjacent short numeric tokens: "three five zero two" -> "3502".
  const joined: string[] = [];
  let run: string[] = [];
  const flush = () => {
    if (!run.length) return;
    joined.push(run.length > 1 ? run.join('') : run[0]!);
    run = [];
  };
  for (const token of output) {
    if (/^\d{1,2}$/.test(token)) run.push(token);
    else {
      flush();
      joined.push(token);
    }
  }
  flush();
  return joined;
}

/**
 * Unicode NFC, punctuation, fillers, native digits, code-mixed number words
 * and a small ASR substitution table. Keeps Indic scripts intact so the
 * lexicon can transliterate them.
 */
export function normalizeText(input: string, language: VoiceLanguageCode): NormalizedText {
  let value = input.normalize('NFC').toLowerCase();
  value = foldNativeDigits(value);
  value = value
    .replace(/[\u200c\u200d]/g, '')
    .replace(/[.,!?;:।॥|/\\()[\]{}"'“”‘’·–—]/g, ' ')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (const substitution of ASR_SUBSTITUTIONS) value = value.replace(substitution.pattern, substitution.replacement);
  let tokens = value.split(' ').filter(Boolean);
  tokens = stripFillers(tokens, language);
  if (language === 'ml') tokens = tokens.flatMap((token) => splitMalayalamSandhi(token).split(' '));
  tokens = splitAttachedSuffixes(tokens, language);
  tokens = convertNumbers(tokens, language);
  tokens = foldRomanNumerals(tokens);
  return { text: tokens.join(' '), tokens };
}

export function tokenizeNormalized(text: string): string[] {
  return text.split(' ').filter(Boolean);
}

/** Token-boundary phrase test, avoiding `to` inside `today`. */
export function includesPhrase(tokens: readonly string[], phrase: readonly string[]): boolean {
  if (!phrase.length || phrase.length > tokens.length) return false;
  for (let index = 0; index <= tokens.length - phrase.length; index += 1) {
    let matched = true;
    for (let offset = 0; offset < phrase.length; offset += 1) {
      if (tokens[index + offset] !== phrase[offset]) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
}

export interface PhraseMatch {
  start: number;
  end: number;
  phrase: string[];
}

/** All token-boundary occurrences, longest first at the same start. */
export function findPhraseMatches(tokens: readonly string[], phrases: readonly string[]): PhraseMatch[] {
  const matches: PhraseMatch[] = [];
  for (const raw of phrases) {
    const phrase = raw.split(' ').filter(Boolean);
    if (!phrase.length) continue;
    for (let index = 0; index <= tokens.length - phrase.length; index += 1) {
      let matched = true;
      for (let offset = 0; offset < phrase.length; offset += 1) {
        if (tokens[index + offset] !== phrase[offset]) {
          matched = false;
          break;
        }
      }
      if (matched) matches.push({ start: index, end: index + phrase.length, phrase });
    }
  }
  return matches.sort((a, b) => a.start - b.start || b.phrase.length - a.phrase.length);
}

const LEADING_ARTICLES = new Set(['the', 'a', 'an']);
const TRAILING_PARTICLES = new Set([
  'please', 'to', 'tak', 'tak?', 'ko', 'ka', 'ki', 'ke', 'se', 'me', 'mein', 'par', 'tak',
  'ge', 'gu', 'ige', 'nalli', 'inda', 'dari', 'vare',
  'ലേക്ക്', 'ഇലേക്ക്', 'നിന്ന്', 'വരെ', 'ല്', 'ഇൽ', 'ഇല്', 'ിന്', 'ഇന്',
  'ಗೆ', 'ಗೂ', 'ಇಗೆ', 'ನಲ್ಲಿ', 'ಇಂದ', 'ವರೆಗೆ', 'ದಾರಿ',
  'को', 'तक', 'से', 'में', 'पर', 'का', 'की', 'के',
  'है', 'हैं', 'हूँ', 'हूं', 'हू', 'ಇದೆ', 'ಇದ್ದೇನೆ', 'ആണ്', 'ഉണ്ട്',
]);

export function cleanSlotTokens(tokens: readonly string[]): string[] {
  let start = 0;
  let end = tokens.length;
  while (start < end && LEADING_ARTICLES.has(tokens[start]!)) start += 1;
  while (end > start && TRAILING_PARTICLES.has(tokens[end - 1]!)) end -= 1;
  return tokens.slice(start, end);
}

export function phraseFromTokens(tokens: readonly string[]): string {
  return tokens.join(' ');
}

export function isIndicLanguage(language: VoiceLanguageCode): boolean {
  return language === 'hi' || language === 'kn' || language === 'ml' || language === 'tcy' || language === 'kok';
}

export function textHasIndicScript(text: string): boolean {
  return hasIndicScript(text);
}
