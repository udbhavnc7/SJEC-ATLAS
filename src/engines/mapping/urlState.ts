import type { PlaceCategory } from '../../types/atlas';
import type { RoutePreference } from '../../types/navigation';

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
  directionsOpen?: boolean;
  routeFromNodeId?: string;
  routeToNodeId?: string;
  routeMode?: RoutePreference;
  camera?: ExploreCameraState;
}

export interface BuildingUrlState {
  buildingId: string;
  floorId?: string;
  roomId?: string;
}

export interface NavigationUrlState {
  fromNodeId?: string;
  toNodeId?: string;
  mode?: RoutePreference;
}

export interface TourUrlState {
  tourId: string;
}

const VALID_CATEGORIES = new Set<PlaceCategory>([
  'food', 'shop', 'department', 'lab', 'classroom', 'hall', 'facility', 'sports', 'admin',
]);

const VALID_PREFERENCES = new Set<RoutePreference>([
  'fastest', 'avoid_stairs', 'avoid_lifts', 'covered',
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
  const rawRouteMode = params.get('routeMode');
  return {
    categories,
    placeId: params.get('place') ?? undefined,
    buildingId: params.get('building') ?? undefined,
    startNodeId: params.get('startNode') ?? undefined,
    directionsOpen: params.get('directions') === '1',
    routeFromNodeId: params.get('routeFrom') ?? undefined,
    routeToNodeId: params.get('routeTo') ?? undefined,
    routeMode: rawRouteMode && VALID_PREFERENCES.has(rawRouteMode as RoutePreference)
      ? rawRouteMode as RoutePreference
      : undefined,
    camera: parseCamera(params.get('cam')),
  };
}

export function serializeExploreUrl(state: ExploreUrlState): string {
  const params = new URLSearchParams();
  if (state.categories.length > 0) params.set('cat', state.categories.join(','));
  if (state.placeId) params.set('place', state.placeId);
  if (state.buildingId) params.set('building', state.buildingId);
  if (state.startNodeId) params.set('startNode', state.startNodeId);
  if (state.directionsOpen) params.set('directions', '1');
  if (state.routeFromNodeId) params.set('routeFrom', state.routeFromNodeId);
  if (state.routeToNodeId) params.set('routeTo', state.routeToNodeId);
  if (state.routeMode) params.set('routeMode', state.routeMode);
  if (state.camera) {
    params.set(
      'cam',
      `${state.camera.lng.toFixed(5)},${state.camera.lat.toFixed(5)},${state.camera.zoom.toFixed(1)}`
    );
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function serializeMapDirectionsUrl(state: {
  fromNodeId?: string;
  toNodeId: string;
  mode?: RoutePreference;
}): string {
  const params = new URLSearchParams({ directions: '1', routeTo: state.toNodeId });
  if (state.fromNodeId) params.set('routeFrom', state.fromNodeId);
  if (state.mode) params.set('routeMode', state.mode);
  return `/?${params.toString()}`;
}

export function parseBuildingUrl(
  pathname: string,
  search: string
): BuildingUrlState | null {
  const match = pathname.match(/\/building\/([^/?#]+)/);
  if (!match) return null;
  const params = new URLSearchParams(search);
  return {
    buildingId: decodeURIComponent(match[1]),
    floorId: params.get('floor') ?? undefined,
    roomId: params.get('room') ?? undefined,
  };
}

export function serializeBuildingUrl(state: BuildingUrlState): string {
  const params = new URLSearchParams();
  if (state.floorId) params.set('floor', state.floorId);
  if (state.roomId) params.set('room', state.roomId);
  const qs = params.toString();
  return `/building/${encodeURIComponent(state.buildingId)}${qs ? `?${qs}` : ''}`;
}

export function parseNavigationUrl(search: string): NavigationUrlState {
  const params = new URLSearchParams(search);
  const rawMode = params.get('mode');
  const mode = rawMode && VALID_PREFERENCES.has(rawMode as RoutePreference)
    ? (rawMode as RoutePreference)
    : undefined;
  return {
    fromNodeId: params.get('from') ?? undefined,
    toNodeId: params.get('to') ?? undefined,
    mode,
  };
}

export function serializeNavigationUrl(state: NavigationUrlState): string {
  const params = new URLSearchParams();
  if (state.fromNodeId) params.set('from', state.fromNodeId);
  if (state.toNodeId) params.set('to', state.toNodeId);
  if (state.mode) params.set('mode', state.mode);
  const qs = params.toString();
  return `/navigate${qs ? `?${qs}` : ''}`;
}

export function parseTourUrl(pathname: string): TourUrlState | null {
  const match = pathname.match(/\/tour\/([^/?#]+)/);
  if (!match) return null;
  return { tourId: decodeURIComponent(match[1]) };
}

export function serializeTourUrl(tourId: string): string {
  return `/tour/${encodeURIComponent(tourId)}`;
}

export function parseStartNode(search: string): string | undefined {
  const params = new URLSearchParams(search);
  return params.get('startNode') ?? undefined;
}
