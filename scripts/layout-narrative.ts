import { parseWalkthroughNarrative } from '../src/engines/layouts/narrative';

const text = process.argv.slice(2).join(' ').trim();
if (!text) {
  console.error('Usage: npm run layout:narrative -- "From <origin> to <destination>: walk ...; arrive at ..."');
  process.exit(1);
}
const draft = parseWalkthroughNarrative(text);
console.log(JSON.stringify(draft, null, 2));
if (draft.ambiguityQuestions.length) {
  console.log('\nAmbiguities requiring owner input:');
  for (const question of draft.ambiguityQuestions) console.log(`- ${question}`);
}
console.log('\nDraft only: narrative parsing never publishes or verifies layout data.');
