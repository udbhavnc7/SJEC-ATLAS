import { describe, expect, it } from 'vitest';
import { isSafeNavigation, parseNlu } from '../parser';
import { grammarFor, recognitionProxyLanguage } from '../grammars';

describe('WO-09 deterministic parser', () => {
  it.each([
    ['en', 'Take me from the Admin Block main entrance to Sanjosh Hall'],
    ['hi', 'मुझे एडमिन ब्लॉक मेन एंट्रेंस से संजोश हॉल तक ले चलो'],
    ['kn', 'ನಾನು ಆಡ್ಮಿನ್ ಬ್ಲಾಕ್ ಮೇನ್ ಎಂಟ್ರೆನ್ಸ್‌ನಿಂದ ಸಂಜೋಶ್ ಹಾಲ್‌ಗೆ ಕರೆದುಕೊಂಡು ಹೋಗಿ'],
    ['ml', 'ഞാൻ അഡ്മിൻ ബ്ലോക്ക് മെയിൻ എൻട്രൻസിൽ നിന്ന് സൻജോഷ് ഹാളിലേക്ക് പോകണം'],
  ] as const)('resolves the acceptance fixture route in %s', (language, text) => {
    const result = parseNlu(text, language);
    expect(result.intent).toBe('navigate');
    expect(result.parser).toBe('compound');
    expect(result.band).toBe('high');
    expect(result.ambiguous).toBe(false);
    expect(result.origin?.entry.routeNodeId).toBe('node-admin-main-ent');
    expect(result.destination?.entry.routeNodeId).toBe('node-admin-sanjosh-hall');
  });

  it('parses origin-only and destination-only utterances', () => {
    const origin = parseNlu('I am near the Central Library', 'en');
    expect(origin.intent).toBe('set_origin');
    expect(origin.parser).toBe('origin_only');
    expect(origin.origin?.entry.routeNodeId).toBe('node-library-main-ent');
    expect(origin.destination).toBeUndefined();

    const destination = parseNlu('Take me to Sanjosh Hall', 'en');
    expect(destination.intent).toBe('navigate');
    expect(destination.parser).toBe('destination_only');
    expect(destination.origin).toBeUndefined();
    expect(destination.destination?.entry.routeNodeId).toBe('node-admin-sanjosh-hall');
  });

  it('parses place information without creating a route', () => {
    const result = parseNlu('Where is Sanjosh Hall?', 'en');
    expect(result.intent).toBe('place_info');
    expect(result.parser).toBe('place_info');
    expect(result.destination?.entry.routeNodeId).toBe('node-admin-sanjosh-hall');
    expect(result.origin).toBeUndefined();
  });

  it('parses nearest-category requests', () => {
    const result = parseNlu('Where is the nearest washroom?', 'en');
    expect(result.intent).toBe('find_nearest');
    expect(result.category).toBe('washroom');
  });

  it('parses whole-utterance commands before navigation cues', () => {
    expect(parseNlu('Repeat that', 'en').intent).toBe('repeat');
    expect(parseNlu('Next step', 'en').intent).toBe('next');
    expect(parseNlu('Go back', 'en').intent).toBe('back');
    expect(parseNlu('Slow down', 'en').intent).toBe('slower');
    expect(parseNlu('Speed up', 'en').intent).toBe('faster');
    expect(parseNlu('Stop navigation', 'en').intent).toBe('stop');
    expect(parseNlu('Where am I?', 'en').intent).toBe('where_am_i');
    expect(parseNlu('I am lost', 'en').intent).toBe('lost');
    expect(parseNlu('Help', 'en').intent).toBe('help');
    expect(parseNlu('Yes', 'en').intent).toBe('confirm_yes');
    expect(parseNlu('No', 'en').intent).toBe('confirm_no');
    expect(parseNlu('फिर से बोलो', 'hi').intent).toBe('repeat');
    expect(parseNlu('ಮತ್ತೆ ಹೇಳಿ', 'kn').intent).toBe('repeat');
    expect(parseNlu('വീണ്ടും പറയൂ', 'ml').intent).toBe('repeat');
  });

  it('returns a language target without changing text', () => {
    const result = parseNlu('Switch to Kannada', 'en');
    expect(result.intent).toBe('change_language');
    expect(result.languageTarget).toBe('kn');
  });

  it('never fabricates a destination for an unknown place', () => {
    const result = parseNlu('Take me to Atlantis', 'en');
    expect(result.destination).toBeUndefined();
    expect(result.origin).toBeUndefined();
    expect(result.band).toBe('low');
    expect(result.ambiguous).toBe(true);
    expect(result.candidates).toHaveLength(0);
  });

  it('returns unknown for empty or meaningless input', () => {
    expect(parseNlu('zzz qqq', 'en').intent).toBe('unknown');
    expect(parseNlu('', 'en').intent).toBe('unknown');
  });

  it('requires both canonical nodes for safe English navigation', () => {
    const safe = parseNlu('Take me from the Admin Block main entrance to Sanjosh Hall', 'en');
    expect(isSafeNavigation(safe)).toBe(true);

    const unsafe = parseNlu('Take me to Atlantis', 'en');
    expect(isSafeNavigation(unsafe)).toBe(false);
  });

  it('uses the Kannada recogniser for Tulu and Hindi for Konkani', () => {
    expect(grammarFor('tcy').code).toBe('kn');
    expect(grammarFor('kok').code).toBe('hi');
    expect(recognitionProxyLanguage('tcy')).toBe('kn');
    expect(recognitionProxyLanguage('kok')).toBe('hi');
  });

  it('does not invent Tulu or Konkani phrase text', () => {
    expect(grammarFor('tcy')).toBe(grammarFor('kn'));
    expect(grammarFor('kok')).toBe(grammarFor('hi'));
  });
});
