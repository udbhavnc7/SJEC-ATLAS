import type {
  Building,
  CampusPlace,
  LngLat,
  PlaceCategory,
  RouteEdge,
  RouteNode,
} from '../../types/atlas';

export const DEFAULT_CAMPUS_CENTER: LngLat = { lng: 74.8991, lat: 12.9106 };
export const DEFAULT_CAMPUS_ZOOM = 17.3;

export const SJEC_MAX_BOUNDS: [[number, number], [number, number]] = [
  [74.893, 12.905],
  [74.904, 12.916],
];

export const CATEGORY_COLOR_HEX: Record<PlaceCategory, string> = {
  food: '#EA580C',
  shop: '#0D9488',
  department: '#4F46E5',
  lab: '#7C3AED',
  classroom: '#2563EB',
  hall: '#E11D48',
  facility: '#059669',
  sports: '#D97706',
  admin: '#475569',
};

export interface GeoJsonFeature<G, P> {
  type: 'Feature';
  id?: string;
  geometry: G;
  properties: P;
}

export interface GeoJsonFeatureCollection<G, P> {
  type: 'FeatureCollection';
  features: Array<GeoJsonFeature<G, P>>;
}

function fallbackBoxAround(center: LngLat): number[][] {
  const dLng = 0.0002;
  const dLat = 0.00014;
  return [
    [center.lng - dLng, center.lat - dLat],
    [center.lng + dLng, center.lat - dLat],
    [center.lng + dLng, center.lat + dLat],
    [center.lng - dLng, center.lat + dLat],
    [center.lng - dLng, center.lat - dLat],
  ];
}

export function buildBuildingsGeoJson(
  buildings: Building[],
  selectedBuildingId?: string
): GeoJsonFeatureCollection<
  { type: 'Polygon'; coordinates: number[][][] },
  {
    id: string;
    name: string;
    abbreviation: string;
    label: string;
    hasIndoorMap: boolean;
    selected: boolean;
    verificationStatus: string;
    height: number;
  }
> {
  return {
    type: 'FeatureCollection',
    features: buildings.map((b) => {
      const ring = b.footprintPolygon?.length
        ? b.footprintPolygon.map((p) => [p.lng, p.lat])
        : fallbackBoxAround(b.center);
      // Realistic architectural height estimate (m) for 3D extrusion
      const estimatedLevels =
        b.id === 'bld-ab3' ? 8 : b.id === 'bld-ab2' ? 6 : b.id === 'bld-ab1' ? 4 : Math.max(2, b.floorIds.length);
      return {
        type: 'Feature',
        id: b.id,
        geometry: {
          type: 'Polygon',
          coordinates: [ring],
        },
        properties: {
          id: b.id,
          name: b.name,
          abbreviation: b.abbreviation,
          label: b.hasIndoorMap ? `${b.abbreviation} · Indoor` : b.abbreviation,
          hasIndoorMap: b.hasIndoorMap,
          selected: b.id === selectedBuildingId,
          verificationStatus: b.verification.status,
          height: Math.round(estimatedLevels * 3.8),
        },
      };
    }),
  };
}

export function buildEntrancesGeoJson(
  buildings: Building[],
  nodes: RouteNode[]
): GeoJsonFeatureCollection<
  { type: 'Point'; coordinates: [number, number] },
  { id: string; label: string; buildingId: string; accessible: boolean }
> {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const features: Array<
    GeoJsonFeature<
      { type: 'Point'; coordinates: [number, number] },
      { id: string; label: string; buildingId: string; accessible: boolean }
    >
  > = [];

  for (const b of buildings) {
    const accessibleSet = new Set(b.accessibleEntranceNodeIds ?? []);
    for (const nodeId of b.entranceNodeIds) {
      const node = nodeMap.get(nodeId);
      if (!node?.coordinates) continue;
      features.push({
        type: 'Feature',
        id: node.id,
        geometry: {
          type: 'Point',
          coordinates: [node.coordinates.lng, node.coordinates.lat],
        },
        properties: {
          id: node.id,
          label: node.label,
          buildingId: b.id,
          accessible: accessibleSet.has(node.id),
        },
      });
    }
  }

  return { type: 'FeatureCollection', features };
}

export function buildPathwaysGeoJson(
  nodes: RouteNode[],
  edges: RouteEdge[]
): GeoJsonFeatureCollection<
  { type: 'LineString'; coordinates: number[][] },
  { id: string; covered: boolean; isAvailable: boolean }
> {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const features: Array<
    GeoJsonFeature<
      { type: 'LineString'; coordinates: number[][] },
      { id: string; covered: boolean; isAvailable: boolean }
    >
  > = [];

  for (const e of edges) {
    if (e.connectionType !== 'outdoor_path') continue;
    const from = nodeMap.get(e.fromNodeId);
    const to = nodeMap.get(e.toNodeId);
    if (!from?.coordinates || !to?.coordinates) continue;
    features.push({
      type: 'Feature',
      id: e.id,
      geometry: {
        type: 'LineString',
        coordinates: [
          [from.coordinates.lng, from.coordinates.lat],
          [to.coordinates.lng, to.coordinates.lat],
        ],
      },
      properties: {
        id: e.id,
        covered: e.covered === true,
        isAvailable: e.isAvailable,
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

export function buildPlacesGeoJson(
  places: CampusPlace[],
  buildings: Building[],
  selectedCategories: PlaceCategory[],
  selectedPlaceId?: string
): GeoJsonFeatureCollection<
  { type: 'Point'; coordinates: [number, number] },
  {
    id: string;
    name: string;
    category: PlaceCategory;
    color: string;
    selected: boolean;
  }
> {
  const buildingMap = new Map(buildings.map((b) => [b.id, b]));
  const filtered =
    selectedCategories.length === 0
      ? places
      : places.filter((p) => selectedCategories.includes(p.category));

  const features: Array<
    GeoJsonFeature<
      { type: 'Point'; coordinates: [number, number] },
      {
        id: string;
        name: string;
        category: PlaceCategory;
        color: string;
        selected: boolean;
      }
    >
  > = [];

  for (const p of filtered) {
    const coords = p.coordinates ?? (p.buildingId ? buildingMap.get(p.buildingId)?.center : undefined);
    if (!coords) continue;
    features.push({
      type: 'Feature',
      id: p.id,
      geometry: {
        type: 'Point',
        coordinates: [coords.lng, coords.lat],
      },
      properties: {
        id: p.id,
        name: p.name,
        category: p.category,
        color: CATEGORY_COLOR_HEX[p.category],
        selected: p.id === selectedPlaceId,
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

export function buildStartPointGeoJson(
  startNode?: RouteNode
): GeoJsonFeatureCollection<
  { type: 'Point'; coordinates: [number, number] },
  { id: string; label: string }
> {
  if (!startNode?.coordinates) {
    return { type: 'FeatureCollection', features: [] };
  }
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        id: startNode.id,
        geometry: {
          type: 'Point',
          coordinates: [startNode.coordinates.lng, startNode.coordinates.lat],
        },
        properties: {
          id: startNode.id,
          label: `Start: ${startNode.label}`,
        },
      },
    ],
  };
}

export function buildOfflineFallbackStyle(theme: 'light' | 'dark') {
  return {
    version: 8 as const,
    name: `sjec-atlas-fallback-${theme}`,
    sources: {
      'sjec-osm-attribution': {
        type: 'geojson' as const,
        data: { type: 'FeatureCollection' as const, features: [] },
        attribution: '© OpenStreetMap contributors',
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background' as const,
        paint: {
          'background-color': theme === 'dark' ? '#0F172A' : '#F3F4F6',
        },
      },
      {
        id: 'attribution-anchor',
        type: 'circle' as const,
        source: 'sjec-osm-attribution',
        paint: { 'circle-radius': 0 },
      },
    ],
  };
}
