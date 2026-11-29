/**
 * Dependency-free intent parser for voice commands.
 *
 * This is deliberately NOT a chatbot: it maps spoken phrases to a small,
 * fixed set of campus actions (search, navigate, step control, locate me)
 * using keyword matching. Anything it cannot classify returns `unknown` so
 * the UI can honestly say "I didn't understand" rather than hallucinating.
 */

export type VoiceIntentType =
  | 'search'
  | 'navigate'
  | 'next_step'
  | 'previous_step'
  | 'repeat_step'
  | 'stop_navigation'
  | 'locate_me'
  | 'help'
  | 'unknown';

export interface VoiceIntent {
  type: VoiceIntentType;
  /** Free-text query extracted from the utterance (place name, room number, ...). */
  query?: string;
  /** 0..1 confidence heuristic. */
  confidence: number;
  /** The language the utterance was parsed under. */
  language: string;
  /** Original transcript, lowercased + trimmed. */
  transcript: string;
}

interface KeywordSet {
  navigate: string[];
  search: string[];
  next: string[];
  previous: string[];
  repeat: string[];
  stop: string[];
  locate: string[];
  help: string[];
}

const KEYWORDS: Record<string, KeywordSet> = {
  en: {
    navigate: ['navigate', 'take me', 'route', 'directions', 'go to', 'lead me', 'guide me'],
    search: ['find', 'search', 'where is', 'where are', 'show', 'locate', 'look for'],
    next: ['next', 'next step', 'forward'],
    previous: ['previous', 'back', 'go back', 'earlier'],
    repeat: ['repeat', 'again', 'say again', 'replay'],
    stop: ['stop', 'cancel', 'end', 'finish', 'quit'],
    locate: ['where am i', 'my location', 'locate me', 'current location'],
    help: ['help', 'what can you do', 'commands'],
  },
  hi: {
    navigate: ['le chalo', 'jaana', 'rasta', 'raasta', 'route', 'direction', 'pahunchao'],
    search: ['dhundo', 'kahan hai', 'kaha hai', 'dikhao', 'find', 'search'],
    next: ['agla', 'aage', 'next'],
    previous: ['pichla', 'peeche', 'back'],
    repeat: ['dobara', 'repeat', 'phir se'],
    stop: ['band', 'stop', 'cancel', 'ruko'],
    locate: ['main kahan', 'meri location', 'kahan hu'],
    help: ['madad', 'help', 'kya kar sakte'],
  },
  ml: {
    navigate: ['pokan', 'ethi pokan', 'route', 'direction', 'ennil'],
    search: ['evide', 'kandu', 'thedi', 'show'],
    next: ['next', 'adutha', 'munnottu'],
    previous: ['pinne', 'thirichu', 'back'],
    repeat: ['repeat', 'vittu parayanam'],
    stop: ['nilkku', 'stop', 'cancel'],
    locate: ['njan evide', 'ente sthalam', 'location'],
    help: ['help', 'sahayam'],
  },
};

function keywordsFor(language: string): KeywordSet {
  if (language in KEYWORDS) return KEYWORDS[language];
  // Konkani/Tulu fall back to Hindi-ish + English keywords.
  return KEYWORDS.hi;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,!?;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function containsAny(text: string, phrases: string[]): boolean {
  return phrases.some((phrase) => text.includes(phrase));
}

function stripCommand(text: string, phrases: string[]): string {
  // Sort by length descending so "where is" wins over "where".
  const sorted = [...phrases].sort((a, b) => b.length - a.length);
  let result = text;
  for (const phrase of sorted) {
    const index = result.indexOf(phrase);
    if (index !== -1) {
      result = (result.slice(0, index) + ' ' + result.slice(index + phrase.length)).trim();
      break;
    }
  }
  result = result.replace(/\s+/g, ' ').trim();
  result = result.replace(/^(to|the|a|an|please|ko|ka|ki|ke|me|se)\s+/i, '').trim();
  return result;
}

export function parseVoiceIntent(transcript: string, language: string): VoiceIntent {
  const cleaned = normalize(transcript);
  if (!cleaned) {
    return { type: 'unknown', confidence: 0, language, transcript: cleaned };
  }

  const keys = keywordsFor(language);

  if (containsAny(cleaned, keys.locate)) {
    return { type: 'locate_me', confidence: 0.8, language, transcript: cleaned };
  }
  if (containsAny(cleaned, keys.help)) {
    return { type: 'help', confidence: 0.8, language, transcript: cleaned };
  }
  if (containsAny(cleaned, keys.stop)) {
    return { type: 'stop_navigation', confidence: 0.85, language, transcript: cleaned };
  }
  if (containsAny(cleaned, keys.next)) {
    return { type: 'next_step', confidence: 0.85, language, transcript: cleaned };
  }
  if (containsAny(cleaned, keys.previous)) {
    return { type: 'previous_step', confidence: 0.85, language, transcript: cleaned };
  }
  if (containsAny(cleaned, keys.repeat)) {
    return { type: 'repeat_step', confidence: 0.85, language, transcript: cleaned };
  }

  const isNavigate = containsAny(cleaned, keys.navigate);
  const isSearch = containsAny(cleaned, keys.search);

  if (isNavigate || isSearch) {
    const phrases = isNavigate ? keys.navigate : keys.search;
    const query = stripCommand(cleaned, phrases);
    if (!query) {
      return {
        type: isNavigate ? 'navigate' : 'search',
        confidence: 0.4,
        language,
        transcript: cleaned,
      };
    }
    return {
      type: isNavigate ? 'navigate' : 'search',
      query,
      confidence: 0.75,
      language,
      transcript: cleaned,
    };
  }

  // Fall back: treat the whole utterance as a search query if it's short.
  if (cleaned.split(' ').length <= 6) {
    return { type: 'search', query: cleaned, confidence: 0.3, language, transcript: cleaned };
  }

  return { type: 'unknown', confidence: 0.1, language, transcript: cleaned };
}
