import type { PlaceCategory, VerificationStatus } from '../../../types/atlas';
import type { VoiceLanguageCode } from '../languageRegistry';

/** Intents defined by the voice spec (docs/04 §6.1). */
export type NluIntent =
  | 'navigate'
  | 'set_origin'
  | 'set_destination'
  | 'find_nearest'
  | 'place_info'
  | 'repeat'
  | 'next'
  | 'back'
  | 'slower'
  | 'faster'
  | 'where_am_i'
  | 'lost'
  | 'stop'
  | 'change_language'
  | 'confirm_yes'
  | 'confirm_no'
  | 'help'
  | 'unknown';

export type ConfidenceBand = 'high' | 'medium' | 'low';

export type LexiconEntityType = 'place' | 'building' | 'room' | 'department' | 'category';

export type LexiconTermSource =
  | 'name'
  | 'alias'
  | 'abbreviation'
  | 'need_tag'
  | 'room_number'
  | 'entrance'
  | 'category'
  | 'localized';

export type MatchMethod =
  | 'exact'
  | 'alias'
  | 'contains'
  | 'phonetic'
  | 'fuzzy'
  | 'need_tag'
  | 'category';

export interface LexiconTerm {
  text: string;
  normalized: string;
  /** Folded Latin key (vowel length / aspiration / script differences collapsed). */
  phonetic: string;
  /** Consonant skeleton, used only for terms with at least four consonant sounds. */
  skeleton: string;
  source: LexiconTermSource;
  weight: number;
}

export interface VoiceLexiconEntry {
  /** Stable key such as `place:plc-sanjosh-hall`. */
  id: string;
  entityType: LexiconEntityType;
  entityId: string;
  label: string;
  routeNodeId?: string;
  buildingId?: string;
  floorId?: string;
  category?: PlaceCategory;
  roomType?: string;
  verificationStatus?: VerificationStatus;
  /** Small preference boost for verified/source records; never changes an exact match. */
  weight: number;
  terms: LexiconTerm[];
}

export interface LexiconMatch {
  entry: VoiceLexiconEntry;
  score: number;
  matchedBy: MatchMethod;
  matchedTerm: string;
  /** Score of the next distinct entity, used to detect ambiguity. */
  runnerUpScore: number;
}

export type NluParser =
  | 'compound'
  | 'destination_only'
  | 'origin_only'
  | 'command'
  | 'set_origin'
  | 'set_destination'
  | 'nearest'
  | 'place_info'
  | 'bare_place'
  | 'unknown';

export interface NluResult {
  intent: NluIntent;
  language: VoiceLanguageCode;
  transcript: string;
  normalized: string;
  origin?: LexiconMatch;
  destination?: LexiconMatch;
  candidates: LexiconMatch[];
  category?: string;
  languageTarget?: VoiceLanguageCode;
  field?: string;
  confidence: number;
  band: ConfidenceBand;
  parser: NluParser;
  ambiguous: boolean;
  diagnostics: string[];
}

export interface LexiconBuildInput {
  places: ReadonlyArray<{
    id: string;
    name: string;
    category: PlaceCategory;
    buildingId?: string;
    floorId?: string;
    routeNodeId?: string;
    verification: { status: VerificationStatus };
    localization?: {
      names?: Partial<Record<VoiceLanguageCode, { text: string; transliteration?: string }>>;
      aliases?: Partial<Record<VoiceLanguageCode, string[]>>;
    };
  }>;
  buildings: ReadonlyArray<{
    id: string;
    name: string;
    abbreviation: string;
    entranceNodeIds: readonly string[];
    verification: { status: VerificationStatus };
  }>;
  rooms: ReadonlyArray<{
    id: string;
    name: string;
    buildingId: string;
    floorId: string;
    roomNumber?: string;
    type: string;
    entranceNodeId?: string;
    placeId?: string;
    verification: { status: VerificationStatus };
  }>;
  departments: ReadonlyArray<{
    id: string;
    officialName: string;
    abbreviation: string;
    placeId: string;
    buildingId?: string;
    floorId?: string;
    verification: { status: VerificationStatus };
  }>;
  aliases: ReadonlyArray<{
    entityType: string;
    entityId: string;
    aliases: readonly string[];
    needTags: readonly string[];
  }>;
  nodes: ReadonlyArray<{
    id: string;
    type: string;
    label: string;
    buildingId?: string;
    floorId?: string;
    verification: { status: VerificationStatus };
  }>;
}

export function confidenceBand(confidence: number): ConfidenceBand {
  if (confidence >= 0.85) return 'high';
  if (confidence >= 0.6) return 'medium';
  return 'low';
}
