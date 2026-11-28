import type { PlaceCategory } from '../../types/atlas';

export interface ExploreUrlState {
  categories: PlaceCategory[];
  placeId?: string;
  buildingId?: string;
  startNodeId?: string;
}

const VALID_CATEGORIES = new Set<PlaceCategory>([
  'food', 'shop', 'department', 'lab', 'classroom', 'hall', 'facility', 'sports', 'admin',
]);

export function parseExploreUrl(search: string): ExploreUrlState {
  const params = new URLSearchParams(search);
  const rawCats = params.get('cat')?.split(',').filter(Boolean) ?? [];
  const categories = rawCats.filter((c): c is PlaceCategory =>
    VALID_CATEGORIES.has(c as PlaceCategory)
  );
  return {
    categories,
    placeId: params.get('place') ?? undefined,
    buildingId: params.get('building') ?? undefined,
    startNodeId: params.get('startNode') ?? undefined,
  };
}

export function serializeExploreUrl(state: ExploreUrlState): string {
  const params = new URLSearchParams();
  if (state.categories.length > 0) params.set('cat', state.categories.join(','));
  if (state.placeId) params.set('place', state.placeId);
  if (state.buildingId) params.set('building', state.buildingId);
  if (state.startNodeId) params.set('startNode', state.startNodeId);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}
