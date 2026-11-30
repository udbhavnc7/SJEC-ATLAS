import { bearingsFromNarrative, type NarrativeTurn } from './bearings';

export type WalkthroughAction =
  | { kind: 'walk'; distance_m: number; direction: string; source_text: string }
  | { kind: 'turn'; direction: 'left' | 'right'; source_text: string }
  | { kind: 'stairs'; direction: 'up' | 'down' | null; floors: number | null; floor_label: string | null; source_text: string }
  | { kind: 'lift'; direction: 'up' | 'down' | null; floor_label: string | null; source_text: string }
  | { kind: 'arrival_view'; opening: string | null; what: string | null; source_text: string }
  | { kind: 'arrive'; destination: string; source_text: string }
  | { kind: 'unresolved'; source_text: string };

export interface NarrativeLayoutDraft {
  origin: string | null;
  destination: string | null;
  actions: WalkthroughAction[];
  ambiguityQuestions: string[];
  bearings: number[];
  publishable: false;
}

function parseAction(text: string): WalkthroughAction {
  const source_text = text.trim().replace(/[.]$/, '');
  const walk = source_text.match(/\bwalk\s+(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)\b(.*)$/i);
  if (walk) return { kind: 'walk', distance_m: Number(walk[1]), direction: walk[2].trim() || 'unspecified', source_text };
  const turn = source_text.match(/\b(?:turn|take)\s+(left|right)\b/i);
  if (turn && !/stairs|staircase/i.test(source_text)) {
    return { kind: 'turn', direction: turn[1].toLowerCase() as 'left' | 'right', source_text };
  }
  const stairs = source_text.match(/\bstairs?\b/i);
  if (stairs) {
    const direction = source_text.match(/\b(up|down)\b/i)?.[1]?.toLowerCase() as 'up' | 'down' | undefined;
    const floors = source_text.match(/\b(\d+)\s+floors?\b/i)?.[1] ?? (/\bnext floor\b/i.test(source_text) ? '1' : undefined);
    const floor_label = source_text.match(/\b(?:floor|level)\s+([\w-]+)\b/i)?.[1] ?? null;
    return { kind: 'stairs', direction: direction ?? null, floors: floors ? Number(floors) : null, floor_label, source_text };
  }
  if (/\blift|elevator\b/i.test(source_text)) {
    const direction = source_text.match(/\b(up|down)\b/i)?.[1]?.toLowerCase() as 'up' | 'down' | undefined;
    const floor_label = source_text.match(/\b(?:floor|level)\s+([\w-]+)\b/i)?.[1] ?? null;
    return { kind: 'lift', direction: direction ?? null, floor_label, source_text };
  }
  const arrive = source_text.match(/\b(?:arrive at|reach|reaches|you are at|entrance of)\s+(.+)$/i);
  if (arrive) return { kind: 'arrive', destination: arrive[1].replace(/^entrance of\s+/i, '').trim(), source_text };
  if (/\b(corridor|opening|opens?|entrance|in front)\b/i.test(source_text)) {
    const openingMatch = source_text.match(/\b(ahead|left|right)\b/i);
    const what = source_text.match(/\b(corridor|hall|door|open area)\b/i)?.[1]?.toLowerCase() ?? null;
    return { kind: 'arrival_view', opening: openingMatch?.[1]?.toLowerCase() ?? null, what, source_text };
  }
  return { kind: 'unresolved', source_text };
}

function parseClause(text: string): WalkthroughAction[] {
  const trimmed = text.trim();
  const turn = trimmed.match(/\b(?:turn|take)\s+(?:a\s+)?(left|right)\b/i);
  const includesConnector = /\bstairs?\b/i.test(trimmed);
  if (turn && includesConnector) {
    const turnAction: WalkthroughAction = {
      kind: 'turn',
      direction: turn[1].toLowerCase() as 'left' | 'right',
      source_text: turn[0],
    };
    const remainder = trimmed.replace(turn[0], '').replace(/\bto\b/i, '').trim();
    return [turnAction, parseAction(remainder)];
  }
  return [parseAction(trimmed)];
}

export function parseWalkthroughNarrative(text: string): NarrativeLayoutDraft {
  const cleaned = text.trim().replace(/^>\s*/gm, '').replace(/\s+/g, ' ');
  const header = cleaned.match(/^from\s+(.+?)\s+to\s+(.+?):\s*(.+)$/i);
  const body = header?.[3] ?? cleaned;
  const actions = body
    .split(/;|\.(?=\s|$)/)
    .map((part) => part.trim())
    .filter(Boolean)
    .flatMap(parseClause);
  const ambiguityQuestions: string[] = [];
  actions.forEach((action, index) => {
    if (action.kind === 'unresolved') ambiguityQuestions.push(`Clarify step ${index + 1}: “${action.source_text}”.`);
    if (action.kind === 'stairs' && action.direction === null) ambiguityQuestions.push(`Does step ${index + 1} go up or down?`);
    if (action.kind === 'stairs' && action.floors === null) ambiguityQuestions.push(`How many floors does step ${index + 1} climb?`);
    if (action.kind === 'stairs' && action.floor_label === null) ambiguityQuestions.push(`Which signed floor does step ${index + 1} reach?`);
    if (action.kind === 'lift' && action.floor_label === null) ambiguityQuestions.push(`Which signed floor does step ${index + 1} reach?`);
  });
  if (!header) ambiguityQuestions.unshift('State the route origin and destination as “From <origin> to <destination>: …”.');
  if (!actions.some((action) => action.kind === 'arrive')) ambiguityQuestions.push('Confirm the destination entrance or arrival point.');

  const turns: NarrativeTurn[] = [];
  for (const action of actions) {
    if (action.kind === 'turn') turns.push({ kind: action.direction });
    if (action.kind === 'walk') turns.push({ kind: 'walk' });
  }
  const bearings = bearingsFromNarrative(turns);

  return {
    origin: header?.[1]?.trim() ?? null,
    destination: header?.[2]?.trim() ?? null,
    actions,
    ambiguityQuestions: [...new Set(ambiguityQuestions)],
    bearings,
    publishable: false,
  };
}
