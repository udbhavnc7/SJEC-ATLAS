import { describe, expect, it } from 'vitest';
import {
  cleanSlotTokens,
  findPhraseMatches,
  includesPhrase,
  normalizeText,
} from '../normalizer';

describe('WO-09 normalizer', () => {
  it('lowercases, strips punctuation and removes English fillers', () => {
    const result = normalizeText('  Please, take me to the Canteen!  ', 'en');
    expect(result.text).toBe('take me to the canteen');
    expect(result.tokens).toEqual(['take', 'me', 'to', 'the', 'canteen']);
  });

  it('removes Hindi fillers and keeps the place words', () => {
    const result = normalizeText('कृपया मुझे संजोश हॉल तक ले चलो', 'hi');
    expect(result.tokens).toContain('संजोश');
    expect(result.tokens).toContain('हॉल');
    expect(result.tokens).not.toContain('कृपया');
  });

  it('splits Kannada attached case suffixes', () => {
    expect(normalizeText('ಸಂಜೋಶ್ ಹಾಲ್‌ಗೆ', 'kn').tokens).toEqual(['ಸಂಜೋಶ್', 'ಹಾಲ್', 'ಗೆ']);
    expect(normalizeText('ಆಡ್ಮಿನ್ ಬ್ಲಾಕ್ ಮೇನ್ ಎಂಟ್ರೆನ್ಸ್‌ನಿಂದ', 'kn').tokens).toEqual([
      'ಆಡ್ಮಿನ್',
      'ಬ್ಲಾಕ್',
      'ಮೇನ್',
      'ಎಂಟ್ರೆನ್ಸ್',
      'ನಿಂದ',
    ]);
  });

  it('does not split Kannada postpositions that end in suffix letters', () => {
    expect(normalizeText('ಕಲಾಮ್ ಆಡಿಟೋರಿಯಂ ಬಗ್ಗೆ ಹೇಳಿ', 'kn').tokens).toContain('ಬಗ್ಗೆ');
    expect(normalizeText('ಕಲಾಮ್ ಆಡಿಟೋರಿಯಂ ಬಗ್ಗೆ ಹೇಳಿ', 'kn').tokens).not.toContain('ಬಗ್');
  });

  it('reverses Malayalam anusvara sandhi before case suffixes', () => {
    expect(normalizeText('ഓഡിറ്റോറിയത്തിലേക്ക്', 'ml').tokens).toEqual(['ഓഡിറ്റോറിയം', 'ലേക്ക്']);
    expect(normalizeText('ഓഡിറ്റോറിയത്തിൽ', 'ml').tokens).toEqual(['ഓഡിറ്റോറിയം', 'ഇൽ']);
  });

  it('splits Malayalam case suffixes', () => {
    expect(normalizeText('കാന്റീനിൽ', 'ml').tokens).toEqual(['കാന്റീന', 'ിൽ']);
    expect(normalizeText('സെൻട്രൽ ലൈബ്രറിയിലേക്ക്', 'ml').tokens).toEqual([
      'സെൻട്രൽ',
      'ലൈബ്രറിയ',
      'ിലേക്ക്',
    ]);
  });

  it('converts English, Hindi, Kannada and Malayalam digit words', () => {
    expect(normalizeText('room three five zero two', 'en').tokens).toEqual(['room', '3502']);
    expect(normalizeText('कमरा तीन पाँच शून्य दो', 'hi').tokens).toEqual(['कमरा', '3502']);
    expect(normalizeText('ಮೂರು ಐದು ಸೊನ್ನೆ ಎರಡು', 'kn').tokens).toEqual(['3502']);
    expect(normalizeText('മൂന്ന് അഞ്ച് പൂജ്യം രണ്ട്', 'ml').tokens).toEqual(['3502']);
  });

  it('folds native digits', () => {
    expect(normalizeText('कमरा ३५०२', 'hi').tokens).toEqual(['कमरा', '3502']);
  });

  it('folds block Roman numerals but not the English pronoun I', () => {
    expect(normalizeText('AB-III main entrance', 'en').tokens).toEqual(['ab', '3', 'main', 'entrance']);
    expect(normalizeText('I am at the Main Gate', 'en').tokens).toEqual([
      'i',
      'am',
      'at',
      'the',
      'main',
      'gate',
    ]);
  });

  it('matches phrases only on token boundaries', () => {
    expect(includesPhrase(['take', 'me', 'to', 'the', 'canteen'], ['to'])).toBe(true);
    expect(includesPhrase(['today'], ['to'])).toBe(false);
    expect(findPhraseMatches(['a', 'b', 'a', 'b'], ['a b']).map((match) => match.start)).toEqual([0, 2]);
  });

  it('cleans leading articles and trailing particles from a slot', () => {
    expect(cleanSlotTokens(['the', 'central', 'library', 'को'])).toEqual(['central', 'library']);
    expect(cleanSlotTokens(['സെൻട്രൽ', 'ലൈബ്രറി', 'ഇൽ'])).toEqual(['സെൻട്രൽ', 'ലൈബ്രറി']);
  });
});
