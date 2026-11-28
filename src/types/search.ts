import type { PlaceCategory, VerificationStatus } from './atlas';

export type SearchEntityFilter =
  | 'all'
  | 'place'
  | 'building'
  | 'room'
  | 'department'
  | 'staff';

export interface SearchQuery {
  text: string;
  entityFilter?: SearchEntityFilter;
  categoryFilter?: PlaceCategory[];
  limit?: number;
}

export interface SearchResult {
  id: string;
  entityType: 'place' | 'building' | 'room' | 'department' | 'staff';
  entityId: string;
  title: string;
  subtitle: string;
  category?: PlaceCategory;
  buildingLabel?: string;
  floorLabel?: string;
  routeNodeId?: string;
  canonicalPath: string;
  verificationStatus: VerificationStatus;
  matchedBy: 'exact' | 'prefix' | 'alias' | 'need_tag' | 'fuzzy';
  score: number;
}
