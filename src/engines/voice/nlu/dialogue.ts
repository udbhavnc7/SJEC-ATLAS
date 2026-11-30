import type { VoiceLanguageCode } from '../languageRegistry';
import type { LexiconMatch, NluIntent, NluResult } from './types';

export type DialoguePhase =
  | 'idle'
  | 'awaiting_origin'
  | 'awaiting_destination'
  | 'awaiting_confirmation'
  | 'awaiting_disambiguation'
  | 'active';

export interface DialogueSlot {
  entryId: string;
  nodeId: string;
  label: string;
}

export type DisambiguationSlot = 'origin' | 'destination';

export interface DialoguePendingRoute {
  origin: DialogueSlot;
  destination: DialogueSlot;
}

export interface DialoguePrompt {
  /** Route phrase catalogue key when one exists; otherwise a UI fallback key. */
  key: string;
  params: Record<string, string>;
  /** English source text; UI localises via the phrase catalogue when possible. */
  fallback: string;
}

export interface DialogueState {
  phase: DialoguePhase;
  language: VoiceLanguageCode;
  origin?: DialogueSlot;
  destination?: DialogueSlot;
  pending?: DialoguePendingRoute;
  candidates: LexiconMatch[];
  disambiguationSlot?: DisambiguationSlot;
  /** Intent of the last parsed utterance, for diagnostics. */
  lastIntent?: NluIntent;
  /** Last prompt the dialogue wants the UI to show or speak. */
  prompt?: DialoguePrompt;
}

export type DialogueAction =
  | {
      type: 'navigate';
      fromNodeId: string;
      toNodeId: string;
      fromLabel: string;
      toLabel: string;
    }
  | {
      type: 'confirm';
      fromNodeId: string;
      toNodeId: string;
      fromLabel: string;
      toLabel: string;
    }
  | {
      type: 'disambiguate';
      slot: DisambiguationSlot;
      candidates: LexiconMatch[];
    }
  | { type: 'ask_origin'; destination: DialogueSlot }
  | { type: 'ask_destination'; origin: DialogueSlot }
  | { type: 'command'; intent: NluIntent }
  | { type: 'change_language'; language: VoiceLanguageCode }
  | { type: 'search'; query: string }
  | { type: 'cancelled' }
  | { type: 'none' };

export interface DialogueTurn {
  state: DialogueState;
  actions: DialogueAction[];
}

function slotFromMatch(match: LexiconMatch): DialogueSlot | undefined {
  const nodeId = match.entry.routeNodeId;
  if (!nodeId) return undefined;
  return { entryId: match.entry.id, nodeId, label: match.entry.label };
}

function readyPrompt(origin: DialogueSlot, destination: DialogueSlot): DialoguePrompt {
  return {
    key: 'ready.prompt',
    params: { origin: origin.label, destination: destination.label },
    fallback: `From ${origin.label} to ${destination.label}. Shall I start?`,
  };
}

export function createDialogueState(language: VoiceLanguageCode = 'en'): DialogueState {
  return { phase: 'idle', language, candidates: [] };
}

export function resetDialogue(
  language: VoiceLanguageCode = 'en',
  previous?: DialogueState
): DialogueState {
  return {
    phase: 'idle',
    language,
    origin: previous?.origin,
    candidates: [],
  };
}

function navigateTurn(state: DialogueState, origin: DialogueSlot, destination: DialogueSlot): DialogueTurn {
  const prompt = readyPrompt(origin, destination);
  return {
    state: {
      ...state,
      phase: 'awaiting_confirmation',
      origin,
      destination,
      pending: { origin, destination },
      candidates: [],
      disambiguationSlot: undefined,
      prompt,
    },
    actions: [
      {
        type: 'confirm',
        fromNodeId: origin.nodeId,
        toNodeId: destination.nodeId,
        fromLabel: origin.label,
        toLabel: destination.label,
      },
    ],
  };
}

function needOrigin(state: DialogueState, destination: DialogueSlot): DialogueTurn {
  const prompt: DialoguePrompt = {
    key: 'nlu.ask_origin',
    params: { destination: destination.label },
    fallback: `Where are you starting from? I have ${destination.label} as the destination.`,
  };
  return {
    state: {
      ...state,
      phase: 'awaiting_origin',
      destination,
      pending: undefined,
      candidates: [],
      disambiguationSlot: undefined,
      prompt,
    },
    actions: [{ type: 'ask_origin', destination }],
  };
}

function needDestination(state: DialogueState, origin: DialogueSlot): DialogueTurn {
  const prompt: DialoguePrompt = {
    key: 'nlu.ask_destination',
    params: { origin: origin.label },
    fallback: `Where do you want to go from ${origin.label}?`,
  };
  return {
    state: {
      ...state,
      phase: 'awaiting_destination',
      origin,
      pending: undefined,
      candidates: [],
      disambiguationSlot: undefined,
      prompt,
    },
    actions: [{ type: 'ask_destination', origin }],
  };
}

function disambiguateTurn(
  state: DialogueState,
  slot: DisambiguationSlot,
  candidates: LexiconMatch[]
): DialogueTurn {
  const prompt: DialoguePrompt = {
    key: 'nlu.choose_place',
    params: { count: String(candidates.length) },
    fallback:
      slot === 'origin'
        ? 'Which starting point did you mean?'
        : 'Which destination did you mean?',
  };
  return {
    state: {
      ...state,
      phase: 'awaiting_disambiguation',
      candidates,
      disambiguationSlot: slot,
      pending: undefined,
      prompt,
    },
    actions: [{ type: 'disambiguate', slot, candidates }],
  };
}

function maybeNavigate(state: DialogueState): DialogueTurn | undefined {
  if (!state.origin || !state.destination) return undefined;
  return navigateTurn(state, state.origin, state.destination);
}

function applyMatch(
  state: DialogueState,
  match: LexiconMatch | undefined,
  slot: DisambiguationSlot
): DialogueTurn | undefined {
  if (!match) return undefined;
  const resolved = slotFromMatch(match);
  if (!resolved) return undefined;
  const next: DialogueState = {
    ...state,
    [slot]: resolved,
  } as DialogueState;
  return maybeNavigate(next);
}

function confirmYes(state: DialogueState): DialogueTurn {
  const pending = state.pending;
  if (pending) {
    return {
      state: {
        ...state,
        phase: 'active',
        origin: pending.origin,
        destination: pending.destination,
        pending: undefined,
        candidates: [],
        prompt: undefined,
      },
      actions: [
        {
          type: 'navigate',
          fromNodeId: pending.origin.nodeId,
          toNodeId: pending.destination.nodeId,
          fromLabel: pending.origin.label,
          toLabel: pending.destination.label,
        },
      ],
    };
  }
  if (state.origin && state.destination) {
    return {
      state: { ...state, phase: 'active', candidates: [] },
      actions: [
        {
          type: 'navigate',
          fromNodeId: state.origin.nodeId,
          toNodeId: state.destination.nodeId,
          fromLabel: state.origin.label,
          toLabel: state.destination.label,
        },
      ],
    };
  }
  return {
    state: { ...state, phase: 'idle', prompt: undefined },
    actions: [{ type: 'none' }],
  };
}

function cancel(state: DialogueState): DialogueTurn {
  return {
    state: {
      ...state,
      phase: 'idle',
      destination: undefined,
      pending: undefined,
      candidates: [],
      disambiguationSlot: undefined,
      prompt: undefined,
    },
    actions: [{ type: 'cancelled' }],
  };
}

/**
 * Apply one NLU result to the dialogue. The manager never creates a route on a
 * guess: both slot nodes must come from canonical entries, and medium/low
 * confidence produces a confirmation or disambiguation turn instead.
 */
export function applyNluResult(state: DialogueState, result: NluResult): DialogueTurn {
  const language = result.language ?? state.language;
  const base: DialogueState = { ...state, language, lastIntent: result.intent, prompt: undefined };

  switch (result.intent) {
    case 'confirm_yes':
      return confirmYes(base);
    case 'confirm_no':
    case 'stop':
      return cancel(base);
    case 'change_language':
      return {
        state: {
          ...base,
          language: result.languageTarget ?? base.language,
          phase: 'idle',
          candidates: [],
          prompt: undefined,
        },
        actions: result.languageTarget
          ? [{ type: 'change_language', language: result.languageTarget }]
          : [{ type: 'none' }],
      };
    case 'repeat':
    case 'next':
    case 'back':
    case 'slower':
    case 'faster':
    case 'where_am_i':
    case 'lost':
    case 'help':
      return {
        state: { ...base, prompt: undefined },
        actions: [{ type: 'command', intent: result.intent }],
      };
    case 'place_info':
    case 'find_nearest':
      if (result.candidates.length > 0) {
        return disambiguateTurn(base, 'destination', result.candidates.slice(0, 6));
      }
      return { state: base, actions: [{ type: 'search', query: result.normalized }] };
    case 'set_origin': {
      if (result.ambiguous) {
        if (result.candidates.length === 0) {
          return {
            state: { ...base, prompt: notUnderstoodPrompt() },
            actions: [{ type: 'search', query: result.normalized }],
          };
        }
        return disambiguateTurn(base, 'origin', result.candidates.slice(0, 6));
      }
      const withOrigin = applyMatch(base, result.origin, 'origin');
      if (withOrigin) return withOrigin;
      if (result.origin) {
        const origin = slotFromMatch(result.origin);
        if (origin) {
          const next = { ...base, origin };
          if (next.destination) {
            return navigateTurn(next, origin, next.destination);
          }
          return needDestination(next, origin);
        }
      }
      return {
        state: { ...base, prompt: notUnderstoodPrompt() },
        actions: [{ type: 'search', query: result.normalized }],
      };
    }
    case 'set_destination': {
      if (result.ambiguous) {
        if (result.candidates.length === 0) {
          return {
            state: { ...base, prompt: notUnderstoodPrompt() },
            actions: [{ type: 'search', query: result.normalized }],
          };
        }
        return disambiguateTurn(base, 'destination', result.candidates.slice(0, 6));
      }
      const withDestination = applyMatch(base, result.destination, 'destination');
      if (withDestination) return withDestination;
      const destination = result.destination ? slotFromMatch(result.destination) : undefined;
      if (destination) {
        const next = { ...base, destination };
        if (next.origin) return navigateTurn(next, next.origin, destination);
        return needOrigin(next, destination);
      }
      return {
        state: { ...base, prompt: notUnderstoodPrompt() },
        actions: [{ type: 'search', query: result.normalized }],
      };
    }
    case 'navigate': {
      if (result.ambiguous) {
        const slot: DisambiguationSlot = result.origin && !result.destination ? 'origin' : 'destination';
        if (result.candidates.length === 0) {
          return {
            state: { ...base, prompt: notUnderstoodPrompt() },
            actions: [{ type: 'search', query: result.normalized }],
          };
        }
        return disambiguateTurn(base, slot, result.candidates.slice(0, 6));
      }
      const origin = result.origin ? slotFromMatch(result.origin) : base.origin;
      const destination = result.destination ? slotFromMatch(result.destination) : base.destination;
      if (origin && destination) {
        if (result.band === 'high' || result.band === 'medium') {
          return navigateTurn(base, origin, destination);
        }
        // Low-confidence fuzzy matches must not even offer a route preview.
        return {
          state: { ...base, prompt: notUnderstoodPrompt() },
          actions: [{ type: 'search', query: result.normalized }],
        };
      }
      if (destination) return needOrigin({ ...base, destination }, destination);
      if (origin) return needDestination({ ...base, origin }, origin);
      return {
        state: { ...base, prompt: notUnderstoodPrompt() },
        actions: [{ type: 'search', query: result.normalized }],
      };
    }
    case 'unknown':
    default:
      if (result.normalized.trim()) {
        return {
          state: { ...base, prompt: notUnderstoodPrompt() },
          actions: [{ type: 'search', query: result.normalized }],
        };
      }
      return {
        state: { ...base, prompt: notUnderstoodPrompt() },
        actions: [{ type: 'none' }],
      };
  }
}

function notUnderstoodPrompt(): DialoguePrompt {
  return {
    key: 'nlu.not_understood',
    params: {},
    fallback: 'I did not catch a place or command. Try “take me to Sanjosh Hall”.',
  };
}

/** Apply a Yes/No confirmation from a button or a recognised utterance. */
export function answerConfirmation(state: DialogueState, accepted: boolean): DialogueTurn {
  if (!accepted) return cancel(state);
  return confirmYes(state);
}

/** Pick a candidate from a disambiguation list (touch chip or ordinal command). */
export function selectDialogueCandidate(state: DialogueState, entryId: string): DialogueTurn {
  const slot = state.disambiguationSlot;
  if (!slot) return { state, actions: [{ type: 'none' }] };
  const match = state.candidates.find((candidate) => candidate.entry.id === entryId);
  if (!match) return { state, actions: [{ type: 'none' }] };
  const resolved = slotFromMatch(match);
  if (!resolved) return { state, actions: [{ type: 'none' }] };
  const next: DialogueState = {
    ...state,
    [slot]: resolved,
    phase: 'idle',
    candidates: [],
    disambiguationSlot: undefined,
    prompt: undefined,
  } as DialogueState;
  const completed = maybeNavigate(next);
  if (completed) return completed;
  return slot === 'origin'
    ? needDestination(next, resolved)
    : needOrigin(next, resolved);
}

/** Explicitly set a slot from a place card, map selection or touch chip. */
export function setDialogueNode(
  state: DialogueState,
  slot: DisambiguationSlot,
  value: DialogueSlot
): DialogueTurn {
  const next: DialogueState = { ...state, [slot]: value, phase: 'idle', prompt: undefined } as DialogueState;
  const completed = maybeNavigate(next);
  if (completed) return completed;
  return slot === 'origin' ? needDestination(next, value) : needOrigin(next, value);
}

export function clearDialogueSlot(state: DialogueState, slot: DisambiguationSlot): DialogueState {
  return { ...state, [slot]: undefined, pending: undefined, phase: 'idle' };
}
