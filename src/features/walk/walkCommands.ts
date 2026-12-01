import type { NluResult } from '@/engines/voice/nlu';
import type { VoiceLanguageCode } from '@/engines/voice/languageRegistry';

export type WalkVoiceAction =
  | { type: 'confirm' }
  | { type: 'back' }
  | { type: 'repeat' }
  | { type: 'slower' }
  | { type: 'faster' }
  | { type: 'where_am_i' }
  | { type: 'lost' }
  | { type: 'stop' }
  | { type: 'change_language'; language: VoiceLanguageCode }
  | { type: 'help' }
  | { type: 'unknown'; reason: 'unknown_intent' | 'not_a_walk_command' };

/**
 * Maps the canonical NLU intents to the small command surface of an active
 * walk. "next" is an explicit progress confirmation; it is never inferred from
 * an ASR transcript without the walker saying it.
 */
export function walkActionFromNlu(result: NluResult): WalkVoiceAction {
  switch (result.intent) {
    case 'next':
    case 'confirm_yes':
      return { type: 'confirm' };
    case 'back':
      return { type: 'back' };
    case 'repeat':
      return { type: 'repeat' };
    case 'slower':
      return { type: 'slower' };
    case 'faster':
      return { type: 'faster' };
    case 'where_am_i':
      return { type: 'where_am_i' };
    case 'lost':
      return { type: 'lost' };
    case 'stop':
      return { type: 'stop' };
    case 'help':
      return { type: 'help' };
    case 'change_language':
      return result.languageTarget
        ? { type: 'change_language', language: result.languageTarget }
        : { type: 'unknown', reason: 'unknown_intent' };
    case 'unknown':
      return { type: 'unknown', reason: 'unknown_intent' };
    default:
      return { type: 'unknown', reason: 'not_a_walk_command' };
  }
}
