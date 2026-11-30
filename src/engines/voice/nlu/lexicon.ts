import type { PlaceCategory, VerificationStatus } from '../../../types/atlas';
import type { VoiceLanguageCode } from '../languageRegistry';
import { cleanSlotTokens, normalizeText } from './normalizer';
import { phoneticKeys, toPhoneticKey, toSkeletonKey } from './transliteration';
import type {
  LexiconBuildInput,
  LexiconEntityType,
  LexiconMatch,
  LexiconTerm,
  LexiconTermSource,
  MatchMethod,
  VoiceLexiconEntry,
} from './types';

const VERIFICATION_WEIGHT: Record<VerificationStatus, number> = {
  verified: 0.04,
  needs_review: 0.02,
  unverified: 0,
  temporarily_unavailable: -0.04,
};

const SOURCE_FACTOR: Record<LexiconTermSource, number> = {
  name: 1,
  alias: 1,
  abbreviation: 1,
  room_number: 1,
  entrance: 0.97,
  localized: 1,
  need_tag: 0.78,
  category: 0.72,
};

const SOURCE_PRIORITY: Record<LexiconTermSource, number> = {
  name: 7,
  room_number: 6,
  localized: 6,
  alias: 5,
  abbreviation: 4,
  entrance: 3,
  need_tag: 2,
  category: 1,
};

export interface VoiceLexicon {
  entries: VoiceLexiconEntry[];
  byId: ReadonlyMap<string, VoiceLexiconEntry>;
  byRouteNodeId: ReadonlyMap<string, VoiceLexiconEntry[]>;
}

export interface ResolveSlotOptions {
  language: VoiceLanguageCode;
  entityTypes?: readonly LexiconEntityType[];
  requireRoute?: boolean;
  limit?: number;
}

export interface SlotResolution {
  matches: LexiconMatch[];
  best?: LexiconMatch;
  ambiguous: boolean;
}

function addTerm(entry: VoiceLexiconEntry, text: string, source: LexiconTermSource): void {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return;
  const normalized = normalizeText(cleaned, 'en').text;
  if (!normalized) return;
  const existing = entry.terms.find((term) => term.normalized === normalized);
  if (existing) {
    if (SOURCE_PRIORITY[source] > SOURCE_PRIORITY[existing.source]) {
      existing.source = source;
      existing.weight = SOURCE_FACTOR[source];
    }
    return;
  }
  const keys = phoneticKeys(normalized);
  entry.terms.push({
    text: cleaned,
    normalized,
    phonetic: keys.phonetic,
    skeleton: keys.skeleton,
    source,
    weight: SOURCE_FACTOR[source],
  });
}

function makeEntry(
  entityType: LexiconEntityType,
  entityId: string,
  label: string,
  verification: VerificationStatus,
  fields: Partial<Omit<VoiceLexiconEntry, 'id' | 'entityType' | 'entityId' | 'label' | 'verificationStatus' | 'weight' | 'terms'>> = {}
): VoiceLexiconEntry {
  return {
    id: `${entityType}:${entityId}`,
    entityType,
    entityId,
    label,
    verificationStatus: verification,
    weight: VERIFICATION_WEIGHT[verification] ?? 0,
    terms: [],
    ...fields,
  };
}

function aliasKey(entityType: string, entityId: string): string {
  return `${entityType}:${entityId}`;
}

export function buildVoiceLexicon(input: LexiconBuildInput): VoiceLexicon {
  const entries: VoiceLexiconEntry[] = [];
  const entryById = new Map<string, VoiceLexiconEntry>();
  const nodeById = new Map(input.nodes.map((node) => [node.id, node]));
  const buildingById = new Map(input.buildings.map((building) => [building.id, building]));
  const placeById = new Map(input.places.map((place) => [place.id, place]));
  const roomById = new Map(input.rooms.map((room) => [room.id, room]));
  const aliasesByEntity = new Map<string, { aliases: string[]; needTags: string[] }>();
  for (const alias of input.aliases) {
    aliasesByEntity.set(aliasKey(alias.entityType, alias.entityId), {
      aliases: [...alias.aliases],
      needTags: [...alias.needTags],
    });
  }

  const add = (entry: VoiceLexiconEntry) => {
    entries.push(entry);
    entryById.set(entry.id, entry);
  };

  for (const place of input.places) {
    const entry = makeEntry('place', place.id, place.name, place.verification.status, {
      routeNodeId: place.routeNodeId,
      buildingId: place.buildingId,
      floorId: place.floorId,
      category: place.category,
    });
    addTerm(entry, place.name, 'name');
    const localizedNames = place.localization?.names ?? {};
    for (const localized of Object.values(localizedNames)) {
      if (localized?.text) addTerm(entry, localized.text, 'localized');
    }
    const localizedAliases = place.localization?.aliases ?? {};
    for (const aliases of Object.values(localizedAliases)) {
      for (const alias of aliases ?? []) addTerm(entry, alias, 'localized');
    }
    add(entry);
  }

  for (const building of input.buildings) {
    const routeNodeId = building.entranceNodeIds[0];
    const entry = makeEntry('building', building.id, building.name, building.verification.status, {
      routeNodeId,
      buildingId: building.id,
    });
    addTerm(entry, building.name, 'name');
    addTerm(entry, building.abbreviation, 'abbreviation');
    for (const nodeId of building.entranceNodeIds) {
      const node = nodeById.get(nodeId);
      if (!node) continue;
      addTerm(entry, node.label, 'entrance');
      addTerm(entry, `${building.abbreviation} entrance`, 'entrance');
      addTerm(entry, `${building.name} entrance`, 'entrance');
      addTerm(entry, `${building.abbreviation} main entrance`, 'entrance');
      addTerm(entry, `${building.name} main entrance`, 'entrance');
      if (/block/i.test(building.name) || /block/i.test(building.abbreviation)) {
        addTerm(entry, `${building.abbreviation} block main entrance`, 'entrance');
        addTerm(entry, `${building.abbreviation} block entrance`, 'entrance');
      }
    }
    add(entry);
  }

  for (const room of input.rooms) {
    // Only rooms with a mapped door can be navigation destinations. Other rooms
    // stay in the existing search index; adding hundreds of generic "Staff Room"
    // entries here would make disambiguation worse without adding a route.
    if (!room.entranceNodeId || room.placeId) continue;
    const building = buildingById.get(room.buildingId);
    const entry = makeEntry('room', room.id, room.name, room.verification.status, {
      routeNodeId: room.entranceNodeId,
      buildingId: room.buildingId,
      floorId: room.floorId,
      roomType: room.type,
    });
    addTerm(entry, room.name, 'name');
    if (room.roomNumber) addTerm(entry, room.roomNumber, 'room_number');
    if (building) addTerm(entry, `${building.abbreviation} ${room.name}`, 'alias');
    add(entry);
  }

  for (const department of input.departments) {
    const place = placeById.get(department.placeId);
    const entry = makeEntry('department', department.id, department.officialName, department.verification.status, {
      routeNodeId: place?.routeNodeId,
      buildingId: department.buildingId,
      floorId: department.floorId,
    });
    addTerm(entry, department.officialName, 'name');
    addTerm(entry, department.abbreviation, 'abbreviation');
    add(entry);
  }

  // Attach canonical search aliases/need tags after all entries exist so a room
  // alias can fall back to its canonical place record.
  for (const [key, alias] of aliasesByEntity) {
    const [entityType, entityId] = key.split(':');
    if (!entityId) continue;
    let entry = entryById.get(key);
    if (!entry && entityType === 'room') {
      const room = roomById.get(entityId);
      if (room?.placeId) entry = entryById.get(`place:${room.placeId}`);
    }
    if (!entry) continue;
    for (const value of alias.aliases) addTerm(entry, value, 'alias');
    for (const value of alias.needTags) addTerm(entry, value, 'need_tag');
  }

  for (const entry of entries) {
    entry.terms.sort((a, b) => b.weight - a.weight || a.normalized.localeCompare(b.normalized));
  }

  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const byRouteNodeId = new Map<string, VoiceLexiconEntry[]>();
  for (const entry of entries) {
    if (!entry.routeNodeId) continue;
    const list = byRouteNodeId.get(entry.routeNodeId) ?? [];
    list.push(entry);
    byRouteNodeId.set(entry.routeNodeId, list);
  }

  return { entries, byId, byRouteNodeId };
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  const current = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(current[j - 1]! + 1, previous[j]! + 1, previous[j - 1]! + cost);
    }
    for (let j = 0; j <= b.length; j += 1) previous[j] = current[j]!;
  }
  return previous[b.length]!;
}

function sourceMethod(source: LexiconTermSource): MatchMethod {
  if (source === 'alias' || source === 'abbreviation' || source === 'entrance' || source === 'localized') return 'alias';
  if (source === 'need_tag') return 'need_tag';
  if (source === 'category') return 'category';
  return 'exact';
}

interface TermScore {
  score: number;
  matchedBy: MatchMethod;
}

function scoreTerm(query: string, queryPhonetic: string, querySkeleton: string, term: LexiconTerm): TermScore | null {
  const factor = term.weight;
  if (!query || !term.normalized) return null;
  const method = sourceMethod(term.source);

  if (query === term.normalized) return { score: Math.min(1, 0.99 * factor + 0.01), matchedBy: method };

  const queryTokens = query.split(' ').filter(Boolean);
  const termTokens = term.normalized.split(' ').filter(Boolean);
  const termSet = new Set(termTokens);

  if (queryTokens.length > 1 && queryTokens.length === termTokens.length && queryTokens.every((token) => termSet.has(token))) {
    return { score: 0.97 * factor, matchedBy: method };
  }

  if (term.normalized.length >= 4 && query.includes(term.normalized)) {
    return { score: 0.9 * factor, matchedBy: 'contains' };
  }
  if (query.length >= 4 && term.normalized.includes(query)) {
    return { score: 0.88 * factor, matchedBy: 'contains' };
  }

  const queryCovered = queryTokens.length > 0 && queryTokens.every((token) => termSet.has(token));
  if (queryCovered && queryTokens.length > 1) {
    return { score: 0.9 * factor, matchedBy: method };
  }

  const common = queryTokens.filter((token) => termSet.has(token)).length;
  const coverage = queryTokens.length ? common / queryTokens.length : 0;
  if (coverage >= 0.6) {
    return { score: (0.62 + coverage * 0.2) * factor, matchedBy: 'contains' };
  }

  if (queryPhonetic.length >= 4 && queryPhonetic === term.phonetic) {
    return { score: 0.88 * factor, matchedBy: 'phonetic' };
  }
  if (
    querySkeleton.length >= 4 ||
    (querySkeleton.length >= 3 && queryTokens.length > 1)
  ) {
    if (querySkeleton === term.skeleton) {
      return { score: 0.88 * factor, matchedBy: 'phonetic' };
    }
  }

  const maxDistance = query.length >= 8 ? 2 : query.length >= 5 ? 1 : 0;
  if (maxDistance > 0) {
    const distance = levenshtein(query, term.normalized);
    if (distance <= maxDistance) {
      return { score: (0.74 - distance * 0.06) * factor, matchedBy: 'fuzzy' };
    }
  }

  // Token-level fuzzy coverage for noisy ASR.
  let fuzzyHits = 0;
  for (const queryToken of queryTokens) {
    if (queryToken.length < 4) continue;
    const allowed = queryToken.length >= 7 ? 2 : 1;
    if (termTokens.some((termToken) => levenshtein(queryToken, termToken) <= allowed)) fuzzyHits += 1;
  }
  if (fuzzyHits > 0) {
    const fuzzyCoverage = fuzzyHits / queryTokens.length;
    if (fuzzyCoverage >= 0.5) return { score: (0.55 + fuzzyCoverage * 0.2) * factor, matchedBy: 'fuzzy' };
  }

  return null;
}

function querySpans(tokens: readonly string[]): string[][] {
  const spans: string[][] = [];
  const maxLength = Math.min(6, tokens.length);
  for (let length = maxLength; length >= 1; length -= 1) {
    for (let start = 0; start <= tokens.length - length; start += 1) {
      spans.push(tokens.slice(start, start + length));
    }
  }
  return spans;
}

export function resolveSlot(lexicon: VoiceLexicon, rawText: string, options: ResolveSlotOptions): SlotResolution {
  const normalized = normalizeText(rawText, options.language);
  const slotTokens = cleanSlotTokens(normalized.tokens);
  const allowedTypes = options.entityTypes ? new Set(options.entityTypes) : undefined;

  const bestByEntry = new Map<string, LexiconMatch>();
  const totalTokens = slotTokens.length || 1;
  for (const span of querySpans(slotTokens)) {
    const query = span.join(' ');
    if (!query) continue;
    const coverageFactor = 0.5 + 0.5 * (span.length / totalTokens);
    const queryPhonetic = toPhoneticKey(query);
    const querySkeleton = toSkeletonKey(query);
    for (const entry of lexicon.entries) {
      if (allowedTypes && !allowedTypes.has(entry.entityType)) continue;
      if (options.requireRoute && !entry.routeNodeId) continue;
      for (const term of entry.terms) {
        const scored = scoreTerm(query, queryPhonetic, querySkeleton, term);
        if (!scored) continue;
        const boosted = Math.min(1, scored.score * coverageFactor + Math.max(0, entry.weight));
        const previous = bestByEntry.get(entry.id);
        if (!previous || boosted > previous.score) {
          bestByEntry.set(entry.id, {
            entry,
            score: boosted,
            matchedBy: scored.matchedBy,
            matchedTerm: term.text,
            runnerUpScore: 0,
          });
        }
      }
    }
  }

  const sorted = [...bestByEntry.values()]
    .sort((a, b) => b.score - a.score || a.entry.label.localeCompare(b.entry.label))
    .slice(0, options.limit ?? 6);
  sorted.forEach((match, index) => {
    const next = sorted[index + 1];
    match.runnerUpScore = next?.score ?? 0;
  });
  const distinct = dedupeByRouteNode(sorted);
  const ambiguous = distinct.length > 1 && distinct[0]!.score - distinct[1]!.score < 0.06;
  return { matches: sorted, best: sorted[0], ambiguous };
}

export interface NearestCategory {
  key: string;
  placeCategories?: PlaceCategory[];
  placeIds?: string[];
  roomTypes?: string[];
  terms: Partial<Record<VoiceLanguageCode, string[]>>;
}

export const NEAREST_CATEGORIES: NearestCategory[] = [
  {
    key: 'washroom',
    roomTypes: ['restroom'],
    terms: {
      en: ['washroom', 'toilet', 'restroom', 'rest room', 'loo'],
      hi: ['शौचालय', 'टॉयलेट', 'वॉशरूम', 'toilet', 'washroom'],
      kn: ['ಶೌಚಾಲಯ', 'ಟಾಯ್ಲೆಟ್', 'ವಾಶ್ರೂಮ್', 'toilet', 'washroom'],
      ml: ['ശുചിമുറി', 'ടോയ്ലറ്റ്', 'വാഷ്റൂം', 'toilet', 'washroom'],
    },
  },
  {
    key: 'food',
    placeCategories: ['food'],
    terms: {
      en: ['food', 'eat', 'hungry', 'canteen', 'cafe', 'cafeteria', 'mess', 'restaurant', 'snack'],
      hi: ['खाना', 'भोजन', 'कैंटीन', 'कैफ़े', 'कैफे', 'भूख', 'food', 'canteen'],
      kn: ['ಊಟ', 'ಆಹಾರ', 'ಕ್ಯಾಂಟೀನ್', 'ಕೆಫೆ', 'ಹಸಿವು', 'food', 'canteen'],
      ml: ['ഭക്ഷണം', 'കാന്റീൻ', 'കഫേ', 'വിശക്കുന്നു', 'food', 'canteen'],
    },
  },
  {
    key: 'bank',
    placeIds: ['plc-pnb-bank'],
    terms: {
      en: ['bank', 'atm', 'cash', 'banking'],
      hi: ['बैंक', 'एटीएम', 'पैसा', 'bank', 'atm'],
      kn: ['ಬ್ಯಾಂಕ್', 'ಎಟಿಎಂ', 'ಹಣ', 'bank', 'atm'],
      ml: ['ബാങ്ക്', 'എടിഎം', 'പണം', 'bank', 'atm'],
    },
  },
  {
    key: 'library',
    placeIds: ['plc-central-library'],
    terms: {
      en: ['library', 'study room', 'reading room'],
      hi: ['पुस्तकालय', 'लाइब्रेरी', 'library'],
      kn: ['ಗ್ರಂಥಾಲಯ', 'ಲೈಬ್ರರಿ', 'library'],
      ml: ['ലൈബ്രറി', 'ഗ്രന്ഥശാല', 'library'],
    },
  },
  {
    key: 'hall',
    placeCategories: ['hall'],
    terms: {
      en: ['hall', 'auditorium', 'conference hall', 'seminar hall'],
      hi: ['हॉल', 'सभागार', 'ऑडिटोरियम', 'hall', 'auditorium'],
      kn: ['ಹಾಲ್', 'ಸಭಾಂಗಣ', 'ಆಡಿಟೋರಿಯಂ', 'hall', 'auditorium'],
      ml: ['ഹാൾ', 'ഓഡിറ്റോറിയം', 'സമ്മേളന ഹാൾ', 'hall', 'auditorium'],
    },
  },
  {
    key: 'lab',
    placeCategories: ['lab'],
    roomTypes: ['lab'],
    terms: {
      en: ['lab', 'laboratory', 'computer lab'],
      hi: ['लैब', 'प्रयोगशाला', 'कंप्यूटर लैब', 'lab'],
      kn: ['ಲ್ಯಾಬ್', 'ಪ್ರಯೋಗಾಲಯ', 'ಕಂಪ್ಯೂಟರ್ ಲ್ಯಾಬ್', 'lab'],
      ml: ['ലാബ്', 'പരീക്ഷണശാല', 'കമ്പ്യൂട്ടർ ലാബ്', 'lab'],
    },
  },
  {
    key: 'stationery',
    placeIds: ['plc-stationery'],
    terms: {
      en: ['stationery', 'xerox', 'printing', 'photocopy', 'bookshop', 'print shop'],
      hi: ['स्टेशनरी', 'ज़ेरॉक्स', 'प्रिंट', 'फोटोकॉपी', 'stationery'],
      kn: ['ಸ್ಟೇಷನರಿ', 'ಜೆರಾಕ್ಸ್', 'ಪ್ರಿಂಟ್', 'ಫೋಟೋಕಾಪಿ', 'stationery'],
      ml: ['സ്റ്റേഷനറി', 'സെറോക്സ്', 'പ്രിന്റ്', 'ഫോട്ടോകോപ്പി', 'stationery'],
    },
  },
  {
    key: 'sports',
    placeCategories: ['sports'],
    placeIds: ['plc-sports-ground', 'plc-basketball-court'],
    terms: {
      en: ['sports', 'ground', 'playground', 'basketball', 'volleyball', 'court', 'track'],
      hi: ['खेल', 'मैदान', 'बास्केटबॉल', 'वॉलीबॉल', 'sports', 'ground'],
      kn: ['ಕ್ರೀಡೆ', 'ಮೈದಾನ', 'ಬಾಸ್ಕೆಟ್ಬಾಲ್', 'ವಾಲಿಬಾಲ್', 'sports', 'ground'],
      ml: ['കായികം', 'മൈതാനം', 'ബാസ്കറ്റ്ബോൾ', 'വോളിബോൾ', 'sports', 'ground'],
    },
  },
];

export interface CategoryResolution {
  category: NearestCategory;
  score: number;
  matchedTerm: string;
}

export function resolveNearestCategory(rawText: string, language: VoiceLanguageCode): CategoryResolution | undefined {
  const normalized = normalizeText(rawText, language);
  const tokens = cleanSlotTokens(normalized.tokens);
  const grammarLanguage: VoiceLanguageCode =
    language === 'tcy' ? 'kn' : language === 'kok' ? 'hi' : language;
  let best: CategoryResolution | undefined;
  for (const category of NEAREST_CATEGORIES) {
    const terms = [
      ...(category.terms[grammarLanguage] ?? []),
      ...(category.terms.en ?? []),
    ];
    for (const term of terms) {
      const termNormalized = normalizeText(term, language).text;
      if (!termNormalized) continue;
      let score = 0;
      if (normalized.text === termNormalized) score = 1;
      else if (tokens.join(' ').includes(termNormalized) || normalized.text.includes(termNormalized)) score = 0.9;
      else if (toPhoneticKey(tokens.join(' ')) === toPhoneticKey(termNormalized)) score = 0.86;
      if (score > (best?.score ?? 0)) best = { category, score, matchedTerm: term };
    }
  }
  return best;
}

export function categoryMatches(lexicon: VoiceLexicon, category: NearestCategory, language: VoiceLanguageCode, limit = 4): LexiconMatch[] {
  const ids = new Set(category.placeIds ?? []);
  const categories = new Set(category.placeCategories ?? []);
  const roomTypes = new Set(category.roomTypes ?? []);
  const candidates = lexicon.entries.filter((entry) => {
    if (ids.has(entry.entityId)) return true;
    if (entry.entityType === 'place' && entry.category && categories.has(entry.category)) return true;
    if (entry.entityType === 'room' && entry.roomType && roomTypes.has(entry.roomType)) return true;
    return false;
  });
  return candidates
    .sort((a, b) => Number(Boolean(b.routeNodeId)) - Number(Boolean(a.routeNodeId)) || a.label.localeCompare(b.label))
    .slice(0, limit)
    .map((entry, index) => ({
      entry,
      score: Math.max(0.62, 0.9 - index * 0.08),
      matchedBy: 'category' as const,
      matchedTerm: category.terms[language]?.[0] ?? category.key,
      runnerUpScore: 0,
    }));
}

export function dedupeByRouteNode(matches: readonly LexiconMatch[]): LexiconMatch[] {
  const seen = new Set<string>();
  const result: LexiconMatch[] = [];
  for (const match of matches) {
    const key = match.entry.routeNodeId ?? match.entry.id;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(match);
  }
  return result;
}
