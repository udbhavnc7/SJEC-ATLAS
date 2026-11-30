import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { VoiceLanguageCode } from '../src/engines/voice/languageRegistry';
import { applyNluResult, createDialogueState } from '../src/engines/voice/nlu/dialogue';
import { parseNlu } from '../src/engines/voice/nlu/parser';
import { routeEdges, routeNodes } from '../src/data/routeGraph';
import { computeRoute } from '../src/engines/routing/astar';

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

interface Corpus {
  language: VoiceLanguageCode;
  reviewStatus: string;
  utterances: CorpusUtterance[];
}

const LANGUAGES = ['en', 'hi', 'kn', 'ml'] as const;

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

function loadCorpus(language: VoiceLanguageCode): Corpus {
  const path = join(process.cwd(), 'tests', 'voice', 'utterances', `${language}.json`);
  return JSON.parse(readFileSync(path, 'utf8')) as Corpus;
}

function checkUtterance(language: VoiceLanguageCode, item: CorpusUtterance): string[] {
  const result = parseNlu(item.text, language);
  const issues: string[] = [];
  if (result.intent !== item.intent) issues.push(`intent ${result.intent} != ${item.intent}`);
  if (item.originNode && result.origin?.entry.routeNodeId !== item.originNode) {
    issues.push(`origin ${result.origin?.entry.routeNodeId ?? '-'} != ${item.originNode}`);
  }
  if (item.destinationNode && result.destination?.entry.routeNodeId !== item.destinationNode) {
    issues.push(`destination ${result.destination?.entry.routeNodeId ?? '-'} != ${item.destinationNode}`);
  }
  if (item.category && result.category !== item.category) {
    issues.push(`category ${result.category ?? '-'} != ${item.category}`);
  }
  if (item.languageTarget && result.languageTarget !== item.languageTarget) {
    issues.push(`language ${result.languageTarget ?? '-'} != ${item.languageTarget}`);
  }
  if (item.expectBand && result.band !== item.expectBand) {
    issues.push(`band ${result.band} != ${item.expectBand}`);
  }
  if (item.expectAmbiguous !== undefined && result.ambiguous !== item.expectAmbiguous) {
    issues.push(`ambiguous ${result.ambiguous} != ${item.expectAmbiguous}`);
  }
  if (item.minCandidates && result.candidates.length < item.minCandidates) {
    issues.push(`candidates ${result.candidates.length} < ${item.minCandidates}`);
  }
  return issues;
}

function acceptance(language: VoiceLanguageCode, text: string): {
  language: VoiceLanguageCode;
  origin: string;
  destination: string;
  band: string;
  confidence: string;
  ambiguous: string;
  dialogue: string;
} {
  const result = parseNlu(text, language);
  const turn = applyNluResult(createDialogueState(language), result);
  return {
    language,
    origin: result.origin?.entry.routeNodeId ?? '-',
    destination: result.destination?.entry.routeNodeId ?? '-',
    band: result.band,
    confidence: result.confidence.toFixed(2),
    ambiguous: result.ambiguous ? 'yes' : 'no',
    dialogue: turn.state.phase,
  };
}

const acceptanceTexts: Record<'en' | 'hi' | 'kn' | 'ml', string> = {
  en: 'Take me from the Admin Block main entrance to Sanjosh Hall',
  hi: 'मुझे एडमिन ब्लॉक मेन एंट्रेंस से संजोश हॉल तक ले चलो',
  kn: 'ನಾನು ಆಡ್ಮಿನ್ ಬ್ಲಾಕ್ ಮೇನ್ ಎಂಟ್ರೆನ್ಸ್‌ನಿಂದ ಸಂಜೋಶ್ ಹಾಲ್‌ಗೆ ಕರೆದುಕೊಂಡು ಹೋಗಿ',
  ml: 'ഞാൻ അഡ്മിൻ ബ്ലോക്ക് മെയിൻ എൻട്രൻസിൽ നിന്ന് സൻജോഷ് ഹാളിലേക്ക് പോകണം',
};

const route = computeRoute(routeNodes, routeEdges, 'node-admin-main-ent', 'node-admin-sanjosh-hall', 'fastest');

console.log('SJEC ATLAS — WO-09 voice NLU evaluation');
console.log('=========================================');
console.log('Acceptance fixture: node-admin-main-ent → node-admin-sanjosh-hall');
console.log(
  `Route fixture check: ${route.status}` +
    (route.status === 'ok' ? `, ${Math.round(route.totalDistanceMeters)} m, ${route.steps.length} steps` : '')
);
console.log('');

let failures = 0;
let total = 0;
const bandCounts: Record<string, number> = {};

for (const language of LANGUAGES) {
  const corpus = loadCorpus(language);
  let corpusFailures = 0;
  const corpusTags = new Set(corpus.utterances.flatMap((item) => item.tags ?? []));
  const missingTags = REQUIRED_TAGS.filter((tag) => !corpusTags.has(tag));
  if (missingTags.length) {
    corpusFailures += 1;
    failures += 1;
    total += 1;
    console.log(`FAIL ${language}: missing corpus tags ${missingTags.join(', ')}`);
  }
  for (const item of corpus.utterances) {
    total += 1;
    const issues = checkUtterance(language, item);
    const result = parseNlu(item.text, language);
    bandCounts[result.band] = (bandCounts[result.band] ?? 0) + 1;
    if (issues.length) {
      corpusFailures += 1;
      failures += 1;
      console.log(`FAIL ${item.id} [${language}] ${issues.join('; ')} :: ${item.text}`);
    }
  }
  console.log(
    `${language}: ${corpus.utterances.length - corpusFailures}/${corpus.utterances.length} passed` +
      ` (review: ${corpus.reviewStatus})`
  );
}

console.log('');
console.log('Acceptance utterances');
console.log('---------------------');
for (const language of LANGUAGES) {
  const row = acceptance(language, acceptanceTexts[language]);
  const ok =
    row.origin === 'node-admin-main-ent' &&
    row.destination === 'node-admin-sanjosh-hall' &&
    row.band === 'high' &&
    row.ambiguous === 'no';
  if (!ok) failures += 1;
  console.log(
    `${ok ? 'PASS' : 'FAIL'} ${language}: ${row.origin} → ${row.destination}` +
      ` | band ${row.band} (${row.confidence}) | ambiguous ${row.ambiguous} | ${row.dialogue}`
  );
}

console.log('');
console.log(`Bands: high ${bandCounts.high ?? 0}, medium ${bandCounts.medium ?? 0}, low ${bandCounts.low ?? 0}`);
console.log('Tulu/Konkani: corpus blocked pending native-speaker review; command-level proxy only.');
console.log(`Result: ${total - failures}/${total} corpus checks + ${LANGUAGES.length} acceptance checks passed.`);

if (failures > 0) process.exitCode = 1;
