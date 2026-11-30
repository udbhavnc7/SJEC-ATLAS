import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseNlu } from '../../src/engines/voice/nlu/parser';
import { applyNluResult, createDialogueState } from '../../src/engines/voice/nlu/dialogue';
import type { VoiceLanguageCode } from '../../src/engines/voice/languageRegistry';
import en from './utterances/en.json';
import hi from './utterances/hi.json';
import kn from './utterances/kn.json';
import ml from './utterances/ml.json';

interface CorpusUtterance {
  id: string;
  text: string;
  intent: string;
  originNode?: string;
  destinationNode?: string;
  category?: string;
  languageTarget?: string;
  expectBand?: string;
  expectAmbiguous?: boolean;
  minCandidates?: number;
  tags?: string[];
}

const REQUIRED_TAGS = [
  'navigate_compound',
  'origin_only',
  'destination_only',
  'nearest',
  'commands',
  'confirm',
  'disambiguation',
  'code_mixed',
  'noisy_asr',
] as const;

interface Corpus {
  language: VoiceLanguageCode;
  reviewStatus: string;
  utterances: CorpusUtterance[];
}

const corpora: Corpus[] = [en, hi, kn, ml] as Corpus[];
const acceptanceLanguageIds: Array<[VoiceLanguageCode, string]> = [
  ['en', 'Take me from the Admin Block main entrance to Sanjosh Hall'],
  ['hi', 'मुझे एडमिन ब्लॉक मेन एंट्रेंस से संजोश हॉल तक ले चलो'],
  ['kn', 'ನಾನು ಆಡ್ಮಿನ್ ಬ್ಲಾಕ್ ಮೇನ್ ಎಂಟ್ರೆನ್ಸ್‌ನಿಂದ ಸಂಜೋಶ್ ಹಾಲ್‌ಗೆ ಕರೆದುಕೊಂಡು ಹೋಗಿ'],
  ['ml', 'ഞാൻ അഡ്മിൻ ബ്ലോക്ക് മെയിൻ എൻട്രൻസിൽ നിന്ന് സൻജോഷ് ഹാളിലേക്ക് പോകണം'],
];

function expectUtterance(language: VoiceLanguageCode, item: CorpusUtterance): void {
  const result = parseNlu(item.text, language);
  expect(result.intent, `${item.id} intent`).toBe(item.intent);
  if (item.originNode) {
    expect(result.origin?.entry.routeNodeId, `${item.id} origin`).toBe(item.originNode);
  }
  if (item.destinationNode) {
    expect(result.destination?.entry.routeNodeId, `${item.id} destination`).toBe(item.destinationNode);
  }
  if (item.category) {
    expect(result.category, `${item.id} category`).toBe(item.category);
  }
  if (item.languageTarget) {
    expect(result.languageTarget, `${item.id} languageTarget`).toBe(item.languageTarget);
  }
  if (item.expectBand) {
    expect(result.band, `${item.id} band`).toBe(item.expectBand);
  }
  if (item.expectAmbiguous !== undefined) {
    expect(result.ambiguous, `${item.id} ambiguous`).toBe(item.expectAmbiguous);
  }
  if (item.minCandidates) {
    expect(result.candidates.length, `${item.id} candidate count`).toBeGreaterThanOrEqual(item.minCandidates);
  }
}

describe('WO-09 voice utterance corpora', () => {
  it.each(corpora.map((corpus) => [corpus.language, corpus] as const))(
    '%s corpus has at least 40 tagged utterances',
    (_language, corpus) => {
      expect(corpus.utterances.length).toBeGreaterThanOrEqual(40);
      const ids = corpus.utterances.map((item) => item.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(corpus.utterances.every((item) => (item.tags?.length ?? 0) > 0)).toBe(true);
    }
  );

  it.each(corpora.map((corpus) => [corpus.language, corpus] as const))(
    '%s corpus covers the WO-09 utterance tags',
    (_language, corpus) => {
      const tags = new Set(corpus.utterances.flatMap((item) => item.tags ?? []));
      for (const tag of REQUIRED_TAGS) expect(tags, `${corpus.language} tag ${tag}`).toContain(tag);
    }
  );

  for (const [language, corpus] of corpora.map((corpus) => [corpus.language, corpus] as const)) {
    describe(`${language} tagged utterances`, () => {
      for (const item of corpus.utterances) {
        it(`${item.id}: ${item.text}`, () => {
          expectUtterance(language, item);
        });
      }
    });
  }

  it.each(acceptanceLanguageIds)('acceptance route resolves in %s', (language, text) => {
    const result = parseNlu(text, language);
    expect(result.intent).toBe('navigate');
    expect(result.band).toBe('high');
    expect(result.ambiguous).toBe(false);
    expect(result.origin?.entry.routeNodeId).toBe('node-admin-main-ent');
    expect(result.destination?.entry.routeNodeId).toBe('node-admin-sanjosh-hall');

    const turn = applyNluResult(createDialogueState(language), result);
    expect(turn.state.phase).toBe('awaiting_confirmation');
    expect(turn.actions.some((action) => action.type === 'confirm')).toBe(true);
    const confirm = turn.actions.find((action) => action.type === 'confirm');
    expect(confirm).toMatchObject({
      fromNodeId: 'node-admin-main-ent',
      toNodeId: 'node-admin-sanjosh-hall',
    });
  });

  it('does not ship Tulu or Konkani corpora without native review', () => {
    const files = readdirSync(join(process.cwd(), 'tests', 'voice', 'utterances'));
    expect(files).not.toContain('tcy.json');
    expect(files).not.toContain('kok.json');
  });
});
