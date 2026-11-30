/**
 * WO-09 NLU boundary.
 *
 * Pure TypeScript, no React imports. The parser reads the canonical campus
 * lexicon built in `campusLexicon.ts`; the dialogue manager turns slot matches
 * into confirm/disambiguate/navigate actions for the UI.
 */

export type {
  ConfidenceBand,
  LexiconEntityType,
  LexiconMatch,
  LexiconTerm,
  LexiconTermSource,
  MatchMethod,
  NluIntent,
  NluParser,
  NluResult,
  VoiceLexiconEntry,
} from './types';
export { confidenceBand } from './types';

export {
  cleanSlotTokens,
  findPhraseMatches,
  includesPhrase,
  normalizeText,
  tokenizeNormalized,
  type NormalizedText,
} from './normalizer';
export {
  hasIndicScript,
  phoneticKeys,
  toLatin,
  toPhoneticKey,
  toSkeletonKey,
} from './transliteration';
export {
  buildVoiceLexicon,
  categoryMatches,
  dedupeByRouteNode,
  NEAREST_CATEGORIES,
  resolveNearestCategory,
  resolveSlot,
  type CategoryResolution,
  type NearestCategory,
  type SlotResolution,
  type VoiceLexicon,
} from './lexicon';
export { campusLexicon, getVoiceTouchChips, VOICE_TOUCH_CHIP_IDS } from './campusLexicon';
export {
  grammarFor,
  LANGUAGE_GRAMMARS,
  recognitionProxyLanguage,
  type CommandIntent,
  type LanguageGrammar,
} from './grammars';
export {
  confidenceOf,
  isSafeNavigation,
  parseNlu,
  parseNluWithLexicon,
} from './parser';
export {
  answerConfirmation,
  applyNluResult,
  clearDialogueSlot,
  createDialogueState,
  resetDialogue,
  selectDialogueCandidate,
  setDialogueNode,
  type DialogueAction,
  type DialoguePendingRoute,
  type DialoguePhase,
  type DialoguePrompt,
  type DialogueSlot,
  type DialogueState,
  type DialogueTurn,
  type DisambiguationSlot,
} from './dialogue';
