import type { VoiceLanguageCode } from '../languageRegistry';
import { campusLexicon } from './campusLexicon';
import {
  cleanSlotTokens,
  findPhraseMatches,
  normalizeText,
  type PhraseMatch,
} from './normalizer';
import { grammarFor, recognitionProxyLanguage, type CommandIntent, type LanguageGrammar } from './grammars';
import {
  categoryMatches,
  dedupeByRouteNode,
  resolveNearestCategory,
  resolveSlot,
  type VoiceLexicon,
} from './lexicon';
import {
  confidenceBand,
  type ConfidenceBand,
  type LexiconMatch,
  type NluIntent,
  type NluParser,
  type NluResult,
} from './types';

const LEADING_SUBJECTS: string[][] = [
  ['i', 'am'], ['i', 'm'], ['im'], ['i'],
  ['main'], ['mein'], ['hum'], ['mujhe'], ['mujhko'], ['mujhe'],
  ['ನಾನು'], ['ನಾನ್'], ['nanu'], ['naanu'], ['ನನಗೆ'], ['nanage'],
  ['ഞാൻ'], ['njan'], ['njhan'], ['എനിക്ക്'], ['enikk'],
  ['मैं'], ['मुझे'], ['मुझको'], ['हम'],
];

const PREFIX_SLOT_LEADERS = new Set([
  'to', 'towards', 'toward', 'the', 'a', 'an',
  'तक', 'को', 'की', 'का', 'के', 'गे', 'ಗೆ', 'ലേക്ക്',
]);

function stripLeadingSubject(tokens: string[]): string[] {
  let result = tokens;
  for (const subject of LEADING_SUBJECTS) {
    if (result.length >= subject.length && subject.every((token, index) => result[index] === token)) {
      result = result.slice(subject.length);
      break;
    }
  }
  return result;
}

function stripSlotLeaders(tokens: string[]): string[] {
  let result = tokens;
  while (result.length && PREFIX_SLOT_LEADERS.has(result[0]!)) result = result.slice(1);
  return result;
}

function cleanExtractedSlot(tokens: string[]): string[] {
  return stripSlotLeaders(stripLeadingSubject(cleanSlotTokens(tokens)));
}

function findCue(tokens: readonly string[], cues: readonly string[]): PhraseMatch | undefined {
  if (!cues.length) return undefined;
  const matches = findPhraseMatches(tokens, cues);
  return matches.sort((a, b) => a.start - b.start || b.phrase.length - a.phrase.length)[0];
}

function isSuffixPhrase(match: PhraseMatch, suffixCues: readonly string[]): boolean {
  const phrase = match.phrase.join(' ');
  return suffixCues.includes(phrase);
}

function firstConnector(tokens: readonly string[], from: number, to: number, connectors: readonly string[]): number {
  if (!connectors.length) return to;
  const matches = findPhraseMatches(tokens.slice(0, to), connectors).filter(
    (match) => match.start >= from && match.end <= to
  );
  return matches.length ? Math.min(...matches.map((match) => match.start)) : to;
}

interface NavigationExtraction {
  originText: string;
  destinationText: string;
  originCue?: PhraseMatch;
  destinationCue?: PhraseMatch;
}

function parseNavigation(tokens: readonly string[], grammar: LanguageGrammar): NavigationExtraction | undefined {
  const originPrefixMatches = findPhraseMatches(tokens, grammar.originCues);
  const originSuffixMatches = findPhraseMatches(tokens, grammar.originSuffixes);
  const destinationPrefixMatches = findPhraseMatches(tokens, grammar.destinationCues).filter(
    (match) => !isSuffixPhrase(match, grammar.destinationSuffixes)
  );
  const destinationSuffixMatches = findPhraseMatches(tokens, grammar.destinationSuffixes);

  const prefixOrigin = originPrefixMatches
    .filter((match) => match.end < tokens.length)
    .sort((a, b) => a.start - b.start || b.phrase.length - a.phrase.length)[0];
  const suffixOrigin = originSuffixMatches
    .filter((match) => match.start > 0)
    .sort((a, b) => a.start - b.start || b.phrase.length - a.phrase.length)[0];

  let originCue: PhraseMatch | undefined;
  let originTokens: string[] = [];
  if (prefixOrigin) {
    originCue = prefixOrigin;
    const nextBoundary = [
      ...destinationPrefixMatches.filter((match) => match.start >= prefixOrigin.end),
      ...destinationSuffixMatches.filter((match) => match.start >= prefixOrigin.end),
    ].sort((a, b) => a.start - b.start)[0];
    const boundary = nextBoundary
      ? nextBoundary.start
      : firstConnector(tokens, prefixOrigin.end, tokens.length, grammar.connectors);
    originTokens = cleanExtractedSlot(tokens.slice(prefixOrigin.end, boundary));
  } else if (suffixOrigin) {
    originCue = suffixOrigin;
    const precedingPrefix = originPrefixMatches.find(
      (match) => match.end <= suffixOrigin.start
    );
    const start = precedingPrefix?.end ?? 0;
    originTokens = cleanExtractedSlot(tokens.slice(start, suffixOrigin.start));
  }

  const originEnd = originCue?.end ?? 0;
  const destinationPrefix = destinationPrefixMatches
    .filter((match) => match.start >= originEnd)
    .sort((a, b) => a.start - b.start || b.phrase.length - a.phrase.length)[0];
  const destinationSuffix = destinationSuffixMatches
    .filter((match) => match.start >= originEnd)
    .sort((a, b) => a.start - b.start || b.phrase.length - a.phrase.length)[0];

  let destinationCue: PhraseMatch | undefined;
  let destinationTokens: string[] = [];
  if (destinationPrefix && (!destinationSuffix || destinationPrefix.start <= destinationSuffix.start)) {
    destinationCue = destinationPrefix;
    const boundary = firstConnector(tokens, destinationPrefix.end, tokens.length, grammar.connectors);
    destinationTokens = cleanExtractedSlot(tokens.slice(destinationPrefix.end, boundary));
  } else if (destinationSuffix) {
    destinationCue = destinationSuffix;
    const originCueEnd = originCue?.end ?? 0;
    const extraOriginSuffixEnd = originCue
      ? [...originPrefixMatches, ...originSuffixMatches]
          .filter((match) => match.start >= originCue.start && match.end <= destinationSuffix.start)
          .reduce((end, match) => Math.max(end, match.end), originCueEnd)
      : originCueEnd;
    const start = extraOriginSuffixEnd;
    destinationTokens = cleanExtractedSlot(tokens.slice(start, destinationSuffix.start));
  }

  if (!originCue && !destinationCue) return undefined;
  return {
    originText: originTokens.join(' '),
    destinationText: destinationTokens.join(' '),
    originCue,
    destinationCue,
  };
}

function navigationResult(
  extraction: NavigationExtraction,
  language: VoiceLanguageCode,
  grammar: LanguageGrammar,
  normalizedText: string,
  transcript: string,
  lexicon: VoiceLexicon
): NluResult {
  const proxyLanguage = recognitionProxyLanguage(language);
  const originResolution = extraction.originText
    ? resolveSlot(lexicon, extraction.originText, {
        language: proxyLanguage,
        requireRoute: true,
        limit: 5,
      })
    : undefined;
  const destinationResolution = extraction.destinationText
    ? resolveSlot(lexicon, extraction.destinationText, {
        language: proxyLanguage,
        requireRoute: true,
        limit: 5,
      })
    : undefined;

  const origin = originResolution?.best;
  const destination = destinationResolution?.best;
  const ambiguous =
    Boolean(originResolution?.ambiguous) ||
    Boolean(destinationResolution?.ambiguous) ||
    (!origin && Boolean(extraction.originText)) ||
    (!destination && Boolean(extraction.destinationText));

  const scores = [
    ...(origin ? [origin.score] : []),
    ...(destination ? [destination.score] : []),
  ];
  let confidence = scores.length ? Math.min(...scores) : 0.35;
  if (origin && destination && ambiguous) confidence = Math.min(confidence, 0.78);
  if (origin && destination) confidence = Math.min(confidence, 0.97);
  if (origin && !destination && extraction.destinationText) confidence = Math.min(confidence, 0.58);
  if (destination && !origin && extraction.originText) confidence = Math.min(confidence, 0.58);
  if (destination && !origin && !extraction.originText) confidence = Math.min(confidence, 0.84);
  if (!origin && !destination) confidence = Math.min(confidence, 0.4);

  const parser: NluParser =
    origin && destination
      ? 'compound'
      : destination
        ? 'destination_only'
        : origin
          ? 'origin_only'
          : 'compound';
  const candidates = destinationResolution?.ambiguous
    ? destinationResolution.matches
    : originResolution?.ambiguous
      ? originResolution.matches
      : destinationResolution?.matches.length
        ? destinationResolution.matches
        : originResolution?.matches ?? [];

  const intent: NluIntent = origin && !destination ? 'set_origin' : 'navigate';
  return {
    intent,
    language,
    transcript,
    normalized: normalizedText,
    origin,
    destination,
    candidates: dedupeByRouteNode(candidates),
    confidence,
    band: confidenceBand(confidence),
    parser,
    ambiguous,
    diagnostics: [
      `grammar:${grammar.code}`,
      `originCue:${extraction.originCue?.phrase.join(' ') ?? 'none'}`,
      `destinationCue:${extraction.destinationCue?.phrase.join(' ') ?? 'none'}`,
    ],
  };
}

function commandResult(
  intent: NluIntent,
  language: VoiceLanguageCode,
  normalizedText: string,
  transcript: string,
  grammar: LanguageGrammar,
  confidence = 0.95
): NluResult {
  return {
    intent,
    language,
    transcript,
    normalized: normalizedText,
    candidates: [],
    confidence,
    band: confidenceBand(confidence),
    parser: 'command',
    ambiguous: false,
    diagnostics: [`grammar:${grammar.code}`, 'command'],
  };
}

function detectLanguageChange(tokens: readonly string[], grammar: LanguageGrammar): VoiceLanguageCode | undefined {
  const cue = findCue(tokens, grammar.languageCues);
  let best: { code: VoiceLanguageCode; length: number } | undefined;
  for (const entry of grammar.languageNames) {
    for (const phrase of entry.phrases) {
      const normalized = normalizeText(phrase, grammar.code).text;
      if (!normalized) continue;
      const phraseTokens = normalized.split(' ');
      const tokenMatch = findPhraseMatches(tokens, [normalized]);
      if (!tokenMatch.length) continue;
      // Without an explicit “speak in …” cue, only a bare language name is a
      // language change. This prevents “ಹಿಂದಿನ” (“previous”) matching “ಹಿಂದಿ”.
      if (!cue && tokens.length > phraseTokens.length + 1) continue;
      if (!best || normalized.length > best.length) best = { code: entry.code, length: normalized.length };
    }
  }
  return best?.code;
}

function detectCommand(
  tokens: readonly string[],
  grammar: LanguageGrammar,
  exactOnly = false
): { intent: CommandIntent; score: number } | undefined {
  let best: { intent: CommandIntent; score: number; length: number } | undefined;
  for (const [intent, phrases] of Object.entries(grammar.commands) as Array<[CommandIntent, string[]]>) {
    for (const phrase of phrases) {
      const matches = findPhraseMatches(tokens, [phrase]);
      for (const match of matches) {
        const extra = tokens.length - match.phrase.length;
        const exact = extra === 0;
        const near = extra <= 2;
        if (exactOnly && !exact) continue;
        if (!near) continue;
        const score = exact ? 0.96 : extra === 1 ? 0.88 : 0.82;
        if (!best || score > best.score || (score === best.score && match.phrase.length > best.length)) {
          best = { intent, score, length: match.phrase.length };
        }
      }
    }
  }
  return best;
}

function matchPlaceInfo(
  tokens: readonly string[],
  grammar: LanguageGrammar,
  language: VoiceLanguageCode,
  normalizedText: string,
  transcript: string,
  lexicon: VoiceLexicon
): NluResult | undefined {
  const cue = findCue(tokens, grammar.placeInfoCues);
  if (!cue) return undefined;
  const after = cleanExtractedSlot(tokens.slice(cue.end));
  const before = cleanExtractedSlot(tokens.slice(0, cue.start));
  const candidates = [after, before].filter((slot) => slot.length > 0);
  let resolution: ReturnType<typeof resolveSlot> | undefined;
  for (const slot of candidates) {
    const attempt = resolveSlot(lexicon, slot.join(' '), {
      language: recognitionProxyLanguage(language),
      limit: 5,
    });
    if (attempt.best && (!resolution?.best || attempt.best.score > resolution.best.score)) {
      resolution = attempt;
    }
  }
  if (!resolution?.best) return undefined;
  const confidence = Math.min(resolution.best.score, 0.9);
  return {
    intent: 'place_info',
    language,
    transcript,
    normalized: normalizedText,
    destination: resolution.best,
    candidates: resolution.matches,
    confidence,
    band: confidenceBand(confidence),
    parser: 'place_info',
    ambiguous: resolution.ambiguous,
    diagnostics: [`grammar:${grammar.code}`, `infoCue:${cue.phrase.join(' ')}`],
  };
}

function ordinalText(match: LexiconMatch | undefined): string {
  return match?.entry.label ?? '';
}

/** Deterministic parse of one normalized utterance against the canonical lexicon. */
export function parseNluWithLexicon(
  transcript: string,
  language: VoiceLanguageCode,
  lexicon: VoiceLexicon
): NluResult {
  const grammar = grammarFor(language);
  const normalized = normalizeText(transcript, language);
  const tokens = normalized.tokens;
  const base = {
    language,
    transcript,
    normalized: normalized.text,
  };

  if (!tokens.length) {
    return {
      ...base,
      intent: 'unknown',
      candidates: [],
      confidence: 0,
      band: 'low',
      parser: 'unknown',
      ambiguous: false,
      diagnostics: ['empty'],
    };
  }

  const languageTarget = detectLanguageChange(tokens, grammar);
  if (languageTarget) {
    return {
      ...base,
      intent: 'change_language',
      languageTarget,
      candidates: [],
      confidence: 0.95,
      band: 'high',
      parser: 'command',
      ambiguous: false,
      diagnostics: [`grammar:${grammar.code}`, `language:${languageTarget}`],
    };
  }

  // Whole-utterance commands (“repeat that”, “next step”, “stop”) must win
  // before navigation parsing, otherwise a word like “से” in “फिर से बोलो”
  // can look like an origin postposition.
  const earlyCommand = detectCommand(tokens, grammar, true);
  if (earlyCommand) {
    return commandResult(earlyCommand.intent, language, normalized.text, transcript, grammar, earlyCommand.score);
  }

  const setOriginCue = findCue(tokens, grammar.setOriginCues);
  if (setOriginCue) {
    const slot = cleanExtractedSlot(tokens.slice(setOriginCue.end));
    const resolution = resolveSlot(lexicon, slot.join(' '), {
      language: recognitionProxyLanguage(language),
      requireRoute: true,
      limit: 5,
    });
    const confidence = resolution.best ? Math.min(resolution.best.score, 0.94) : 0.35;
    return {
      ...base,
      intent: 'set_origin',
      origin: resolution.best,
      candidates: resolution.matches,
      confidence,
      band: confidenceBand(confidence),
      parser: 'set_origin',
      ambiguous: resolution.ambiguous,
      diagnostics: [`grammar:${grammar.code}`, 'explicit-origin'],
    };
  }

  const setDestinationCue = findCue(tokens, grammar.setDestinationCues);
  if (setDestinationCue) {
    const slot = cleanExtractedSlot(tokens.slice(setDestinationCue.end));
    const resolution = resolveSlot(lexicon, slot.join(' '), {
      language: recognitionProxyLanguage(language),
      requireRoute: true,
      limit: 5,
    });
    const confidence = resolution.best ? Math.min(resolution.best.score, 0.94) : 0.35;
    return {
      ...base,
      intent: 'set_destination',
      destination: resolution.best,
      candidates: resolution.matches,
      confidence,
      band: confidenceBand(confidence),
      parser: 'set_destination',
      ambiguous: resolution.ambiguous,
      diagnostics: [`grammar:${grammar.code}`, 'explicit-destination'],
    };
  }

  const navigation = parseNavigation(tokens, grammar);
  if (navigation && (navigation.originText || navigation.destinationText)) {
    return navigationResult(navigation, language, grammar, normalized.text, transcript, lexicon);
  }

  const nearestCue = findCue(tokens, grammar.nearestCues);
  if (nearestCue) {
    const categoryText = cleanExtractedSlot(tokens.slice(nearestCue.end)).join(' ') ||
      cleanExtractedSlot(tokens.slice(0, nearestCue.start)).join(' ');
    const category = resolveNearestCategory(categoryText, recognitionProxyLanguage(language));
    if (category) {
      const matches = categoryMatches(lexicon, category.category, recognitionProxyLanguage(language));
      const confidence = Math.min(0.85, category.score * 0.85);
      return {
        ...base,
        intent: 'find_nearest',
        category: category.category.key,
        candidates: matches,
        confidence,
        band: confidenceBand(confidence),
        parser: 'nearest',
        ambiguous: matches.length > 1,
        diagnostics: [`grammar:${grammar.code}`, `category:${category.category.key}`, `term:${category.matchedTerm}`],
      };
    }
  }

  const placeInfo = matchPlaceInfo(tokens, grammar, language, normalized.text, transcript, lexicon);
  if (placeInfo) return placeInfo;

  const command = detectCommand(tokens, grammar);
  if (command) {
    return commandResult(command.intent, language, normalized.text, transcript, grammar, command.score);
  }

  const bareResolution = resolveSlot(lexicon, normalized.text, {
    language: recognitionProxyLanguage(language),
    requireRoute: true,
    limit: 5,
  });
  if (bareResolution.best) {
    const confidence = Math.min(bareResolution.best.score, 0.78);
    return {
      ...base,
      intent: 'navigate',
      destination: bareResolution.best,
      candidates: bareResolution.matches,
      confidence,
      band: confidenceBand(confidence),
      parser: 'bare_place',
      ambiguous: bareResolution.ambiguous,
      diagnostics: [`grammar:${grammar.code}`, `bare:${ordinalText(bareResolution.best)}`],
    };
  }

  return {
    ...base,
    intent: 'unknown',
    candidates: [],
    confidence: 0.15,
    band: 'low',
    parser: 'unknown',
    ambiguous: false,
    diagnostics: [`grammar:${grammar.code}`, 'no-match'],
  };
}

export function parseNlu(transcript: string, language: VoiceLanguageCode): NluResult {
  return parseNluWithLexicon(transcript, language, campusLexicon);
}

/**
 * True only when both slots are unambiguous and matched by a canonical name or
 * alias. The dialogue manager still reads the pair back before starting.
 */
export function isSafeNavigation(result: NluResult): boolean {
  return Boolean(
    result.intent === 'navigate' &&
    result.origin?.entry.routeNodeId &&
    result.destination?.entry.routeNodeId &&
    result.band === 'high' &&
    !result.ambiguous &&
    ['exact', 'alias'].includes(result.origin.matchedBy) &&
    ['exact', 'alias'].includes(result.destination.matchedBy)
  );
}

export function confidenceOf(result: NluResult): ConfidenceBand {
  return result.band;
}
