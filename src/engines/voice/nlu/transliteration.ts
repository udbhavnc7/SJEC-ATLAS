/**
 * Script-aware phonetic keys.
 *
 * The voice spec (§6.3) asks for script → Latin phonemes, then folded
 * phonetic keys. We implement an ISO-15919-lite transliteration for the three
 * Indic scripts used by SJEC ATLAS and collapse vowel quality/aspiration so a
 * Kannada or Malayalam rendering of an English place name can match the
 * canonical Latin name. This is a matching aid, never a translation.
 */

const DEVANAGARI_CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ng',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'ny',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh', ष: 'sh', स: 's', ह: 'h', ळ: 'l',
  क़: 'q', ख़: 'kh', ग़: 'g', ज़: 'z', ड़: 'r', ढ़: 'rh', फ़: 'f', य़: 'y',
};

const DEVANAGARI_VOWELS: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ii', उ: 'u', ऊ: 'uu', ऋ: 'ri',
  ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऍ: 'e', ऑ: 'o', ॐ: 'om',
};

const DEVANAGARI_SIGNS: Record<string, string> = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॅ': 'e', 'ॉ': 'o',
  'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '',
};

const KANNADA_CONSONANTS: Record<string, string> = {
  ಕ: 'k', ಖ: 'kh', ಗ: 'g', ಘ: 'gh', ಙ: 'ng',
  ಚ: 'ch', ಛ: 'chh', ಜ: 'j', ಝ: 'jh', ಞ: 'ny',
  ಟ: 't', ಠ: 'th', ಡ: 'd', ಢ: 'dh', ಣ: 'n',
  ತ: 't', ಥ: 'th', ದ: 'd', ಧ: 'dh', ನ: 'n',
  ಪ: 'p', ಫ: 'ph', ಬ: 'b', ಭ: 'bh', ಮ: 'm',
  ಯ: 'y', ರ: 'r', ಱ: 'r', ಲ: 'l', ಳ: 'l', ವ: 'v', ಶ: 'sh', ಷ: 'sh', ಸ: 's', ಹ: 'h', ೞ: 'l',
};

const KANNADA_VOWELS: Record<string, string> = {
  ಅ: 'a', ಆ: 'aa', ಇ: 'i', ಈ: 'ii', ಉ: 'u', ಊ: 'uu', ಋ: 'ri',
  ಎ: 'e', ಏ: 'ee', ಐ: 'ai', ಒ: 'o', ಓ: 'oo', ಔ: 'au',
};

const KANNADA_SIGNS: Record<string, string> = {
  'ಾ': 'aa', 'ಿ': 'i', 'ೀ': 'ii', 'ು': 'u', 'ೂ': 'uu', 'ೃ': 'ri',
  'ೆ': 'e', 'ೇ': 'ee', 'ೈ': 'ai', 'ೊ': 'o', 'ೋ': 'oo', 'ೌ': 'au',
  'ಂ': 'n', 'ಃ': 'h', '್': '',
};

const MALAYALAM_CONSONANTS: Record<string, string> = {
  ക: 'k', ഖ: 'kh', ഗ: 'g', ഘ: 'gh', ങ: 'ng',
  ച: 'ch', ഛ: 'chh', ജ: 'j', ഝ: 'jh', ഞ: 'ny',
  ട: 't', ഠ: 'th', ഡ: 'd', ഢ: 'dh', ണ: 'n',
  ത: 't', ഥ: 'th', ദ: 'd', ധ: 'dh', ന: 'n',
  പ: 'p', ഫ: 'ph', ബ: 'b', ഭ: 'bh', മ: 'm',
  യ: 'y', ര: 'r', ല: 'l', ള: 'l', ഴ: 'zh', വ: 'v', ശ: 'sh', ഷ: 'sh', സ: 's', ഹ: 'h', റ: 'r',
  ൻ: 'n', ർ: 'r', ൽ: 'l', ൾ: 'l', ൺ: 'n', ൿ: 'k',
};

const MALAYALAM_VOWELS: Record<string, string> = {
  അ: 'a', ആ: 'aa', ഇ: 'i', ഈ: 'ii', ഉ: 'u', ഊ: 'uu', ഋ: 'ri',
  എ: 'e', ഏ: 'ee', ഐ: 'ai', ഒ: 'o', ഓ: 'oo', ഔ: 'au',
};

const MALAYALAM_SIGNS: Record<string, string> = {
  'ാ': 'aa', 'ി': 'i', 'ീ': 'ii', 'ു': 'u', 'ൂ': 'uu', 'ൃ': 'ri',
  'െ': 'e', 'േ': 'ee', 'ൈ': 'ai', 'ൊ': 'o', 'ോ': 'oo', 'ൌ': 'au', 'ൗ': 'au',
  // Anusvara is written “ം”. At the end of English loanwords it is pronounced
  // /m/ (ഓഡിറ്റോറിയം → auditorium), so map it to m rather than n.
  'ം': 'm', 'ഃ': 'h', '്': '',
};

type ScriptMap = {
  consonants: Record<string, string>;
  vowels: Record<string, string>;
  signs: Record<string, string>;
};

const SCRIPTS: ScriptMap[] = [
  { consonants: DEVANAGARI_CONSONANTS, vowels: DEVANAGARI_VOWELS, signs: DEVANAGARI_SIGNS },
  { consonants: KANNADA_CONSONANTS, vowels: KANNADA_VOWELS, signs: KANNADA_SIGNS },
  { consonants: MALAYALAM_CONSONANTS, vowels: MALAYALAM_VOWELS, signs: MALAYALAM_SIGNS },
];

const MALAYALAM_CONJUNCTIONS: Array<[string, string]> = [
  ['ന്റ', 'nt'], ['ണ്ട', 'nt'], ['ന്ത', 'nt'], ['ങ്ക', 'nk'], ['ഞ്ച', 'nc'],
  ['മ്പ', 'mp'], ['സ്റ്റ', 'st'], ['ഷ്ട', 'st'], ['ക്ഷ', 'ks'], ['ജ്ഞ', 'gn'],
  ['ക്ക', 'kk'], ['ച്ച', 'cc'], ['ട്ട', 'tt'], ['പ്പ', 'pp'], ['റ്റ', 'tt'],
  ['ത്ത', 'tt'], ['ദ്ധ', 'dd'], ['ഗ്ഗ', 'gg'], ['ബ്ബ', 'bb'], ['ല്ല', 'll'],
];

const SCRIPT_CHARACTER = /[\u0900-\u097f\u0c80-\u0cff\u0d00-\u0d7f]/u;

export function hasIndicScript(text: string): boolean {
  return /[\u0900-\u097f\u0c80-\u0cff\u0d00-\u0d7f]/u.test(text);
}

function transliterateWith(text: string, map: ScriptMap): string {
  let output = '';
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    const consonant = map.consonants[char];
    if (consonant) {
      output += consonant;
      const next = text[index + 1] ?? '';
      if (next !== '्' && next !== '್' && next !== '്' && !(next in map.signs)) output += 'a';
      continue;
    }
    const vowel = map.vowels[char];
    if (vowel) {
      output += vowel;
      continue;
    }
    const sign = map.signs[char];
    if (sign !== undefined) {
      output += sign;
      continue;
    }
    output += char;
  }
  return output;
}

/**
 * Rough Latin transliteration for any supported script. Latin text is returned
 * with diacritics stripped so ISO-style spellings also fold cleanly.
 */
export function toLatin(text: string): string {
  let value = text.normalize('NFC');
  if (SCRIPT_CHARACTER.test(value)) {
    if (/[\u0d00-\u0d7f]/u.test(value)) {
      for (const [sequence, latin] of MALAYALAM_CONJUNCTIONS) {
        value = value.split(sequence).join(latin);
      }
    }
    for (const map of SCRIPTS) {
      if ([...value].some((char) => char in map.consonants || char in map.vowels)) {
        value = transliterateWith(value, map);
        break;
      }
    }
  }
  return value
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[‘’'`]/g, '')
    .toLowerCase();
}

/**
 * Folded, vowel-quality-insensitive key. Every vowel becomes `a`, aspiration
 * and retroflex distinctions collapse, digraphs are normalised, doubled
 * letters are removed and a trailing inherent vowel is dropped.
 */
export function toPhoneticKey(text: string): string {
  let value = toLatin(text)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  value = value
    .replace(/ph/g, 'f')
    .replace(/sh/g, 's')
    .replace(/chh/g, 'c')
    .replace(/ch/g, 'c')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/jh/g, 'j')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/bh/g, 'b')
    .replace(/zh/g, 'l')
    .replace(/rh/g, 'r')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/w/g, 'v')
    .replace(/y/g, '')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/q/g, 'k')
    .replace(/z/g, 'j');

  value = value.replace(/[aeiouy]/g, 'a').replace(/(.)\1+/g, '$1');
  value = value.replace(/\ba\b/g, ' ').replace(/\s+/g, ' ').trim();
  value = value.replace(/(^|\s)a(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  value = value.replace(/a$/g, '');
  return value;
}

/** Consonant skeleton; only useful for terms with enough signal. */
export function toSkeletonKey(text: string): string {
  return toPhoneticKey(text)
    .replace(/[a\s]/g, '')
    .replace(/h/g, '')
    .replace(/(.)\1+/g, '$1');
}

export function phoneticKeys(text: string): { phonetic: string; skeleton: string } {
  return { phonetic: toPhoneticKey(text), skeleton: toSkeletonKey(text) };
}
