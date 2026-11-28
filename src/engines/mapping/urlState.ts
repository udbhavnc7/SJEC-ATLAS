import type { PlaceCategory } from '../../types/atlas';

export interface ExploreCameraState {
  lng: number;
  lat: number;
  zoom: number;
}

export interface ExploreUrlState {
  categories: PlaceCategory[];
  placeId?: string;
  buildingId?: string;
  startNodeId?: string;
  camera?: ExploreCameraState;
}

const VALID_CATEGORIES = new Set<PlaceCategory>([
  'food', 'shop', 'department', 'lab', 'classroom', 'hall', 'facility', 'sports', 'admin',
]);

function parseCamera(raw: string | null): ExploreCameraState | undefined {
  if (!raw) return undefined;
  const parts = raw.split(',').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return undefined;
  const [lng, lat, zoom] = parts;
  return { lng, lat, zoom };
}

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
    camera: parseCamera(params.get('cam')),
  };
}

export function serializeExploreUrl(state: ExploreUrlState): string {
  const params = new URLSearchParams();
  if (state.categories.length > 0) params.set('cat', state.categories.join(','));
  if (state.placeId) params.set('place', state.placeId);
  if (state.buildingId) params.set('building', state.buildingId);
  if (state.startNodeId) params.set('startNode', state.startNodeId);
  if (state.camera) {
    params.set(
      'cam',
      `${state.camera.lng.toFixed(5)},${state.camera.lat.toFixed(5)},${state.camera.zoom.toFixed(1)}`
    );
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}
