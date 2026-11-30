import { describe, expect, it } from 'vitest';
import {
  hasIndicScript,
  phoneticKeys,
  toLatin,
  toPhoneticKey,
  toSkeletonKey,
} from '../transliteration';

describe('WO-09 transliteration and folded keys', () => {
  it('detects Indic scripts', () => {
    expect(hasIndicScript('Sanjosh Hall')).toBe(false);
    expect(hasIndicScript('संजोश हॉल')).toBe(true);
    expect(hasIndicScript('ಸಂಜೋಶ್ ಹಾಲ್')).toBe(true);
    expect(hasIndicScript('സൻജോഷ് ഹാൾ')).toBe(true);
  });

  it('strips Latin diacritics', () => {
    expect(toLatin('Sanjōsh')).toBe('sanjosh');
  });

  it('folds Kannada and English spellings to the same consonant skeleton', () => {
    const kannada = phoneticKeys('ಸಂಜೋಶ್ ಹಾಲ್');
    const english = phoneticKeys('Sanjosh Hall');
    expect(kannada.skeleton).toBe(english.skeleton);
  });

  it('folds Malayalam and English spellings to the same consonant skeleton', () => {
    const malayalam = phoneticKeys('സൻജോഷ് ഹാൾ');
    const english = phoneticKeys('Sanjosh Hall');
    expect(malayalam.skeleton).toBe(english.skeleton);
  });

  it('treats Malayalam anusvara as m in English loanwords', () => {
    expect(toPhoneticKey('ഓഡിറ്റോറിയം')).toBe(toPhoneticKey('Auditorium'));
    expect(toPhoneticKey('കലാം ഓഡിറ്റോറിയം')).toBe(toPhoneticKey('Kalam Auditorium'));
  });

  it('keeps numeric room tokens intact', () => {
    expect(toSkeletonKey('AB-III 3502')).toContain('3502');
    expect(toPhoneticKey('Room 3502')).toBe('ram 3502');
  });

  it('does not make short noise a strong skeleton match', () => {
    expect(toSkeletonKey('a')).toBe('');
    expect(toSkeletonKey('the').length).toBeLessThan(3);
  });
});
