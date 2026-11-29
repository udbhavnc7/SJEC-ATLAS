import type {
  Building,
  CampusPlace,
  LngLat,
  PlaceCategory,
  RouteEdge,
  RouteNode,
} from '../../types/atlas';

const hiddenMapBuildingIds = new Set(['bld-depot']);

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
    features: buildings.filter((b) => !hiddenMapBuildingIds.has(b.id)).map((b) => {
      const ring = b.footprintPolygon?.length
        ? b.footprintPolygon.map((p) => [p.lng, p.lat])
        : fallbackBoxAround(b.center);
      // Ground/mezzanine records are selectable indoor levels, not extra storeys.
      const estimatedLevels = b.storeyCount ?? Math.max(1, b.floorIds.length);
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
          label: b.hasIndoorMap ? `${b.abbreviation} · ${estimatedLevels}F` : b.abbreviation,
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
    if (hiddenMapBuildingIds.has(b.id)) continue;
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
    // The routing graph contains direct node-to-node shortcuts for search.
    // Drawing every shortcut makes the map look like a web of scattered roads.
    // The mapped road network comes from the scene GeoJSON; keep only the
    // confirmed covered Admin ↔ AB-I walkway in the base map.
    if (e.id !== 'edge-admin-ab1' || e.connectionType !== 'outdoor_path') continue;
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
    if (p.buildingId && hiddenMapBuildingIds.has(p.buildingId)) continue;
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

export interface CampusSceneJsonPayload {
  origin: { lng: number; lat: number };
  boundaryM?: Array<[number, number]>;
  areas?: Array<{
    id: string;
    name?: string;
    kind: string;
    color?: string;
    polygonM: Array<[number, number]>;
  }>;
  roads?: Array<{
    name?: string;
    highway: string;
    isPedestrian?: boolean;
    width?: number;
    pointsM: Array<[number, number]>;
  }>;
  marks?: Array<{
    color?: string;
    width?: number;
    pointsM: Array<[number, number]>;
  }>;
  amphi?: {
    centerM: [number, number];
    radius: number;
  };
}

export function buildCampusSceneGeoJson(scene: CampusSceneJsonPayload): {
  areasFc: GeoJsonFeatureCollection<{ type: 'Polygon'; coordinates: number[][][] }, { id: string; kind: string; color: string }>;
  roadsFc: GeoJsonFeatureCollection<{ type: 'LineString'; coordinates: number[][] }, { kind: string; pedestrian: boolean; width: number }>;
  marksFc: GeoJsonFeatureCollection<{ type: 'LineString'; coordinates: number[][] }, { color: string }>;
} {
  const mPerLat = 111320;
  const mPerLng = 111320 * Math.cos((scene.origin.lat * Math.PI) / 180);
  const toLL = ([mx, mn]: [number, number]): [number, number] => [
    +(scene.origin.lng + mx / mPerLng).toFixed(6),
    +(scene.origin.lat + mn / mPerLat).toFixed(6),
  ];

  const areaFeatures: Array<
    GeoJsonFeature<{ type: 'Polygon'; coordinates: number[][][] }, { id: string; kind: string; color: string }>
  > = [];

  if (scene.boundaryM && scene.boundaryM.length >= 3) {
    const ring = scene.boundaryM.map(toLL);
    ring.push(ring[0]);
    areaFeatures.push({
      type: 'Feature',
      id: 'campus-boundary-lawn',
      geometry: { type: 'Polygon', coordinates: [ring] },
      properties: { id: 'campus-boundary-lawn', kind: 'campus_lawn', color: '#DCECC9' },
    });
  }

  for (const a of scene.areas ?? []) {
    if (a.polygonM.length < 3) continue;
    const ring = a.polygonM.map(toLL);
    ring.push(ring[0]);
    const colorMap: Record<string, string> = {
      football_pitch: '#4ADE80',
      running_track: '#D97757',
      manicured_lawn: '#4ADE80',
      plaza_pavement: '#E7E0D3',
      basketball_court: '#E2E8F0',
      parking_lot: '#788180',
      volleyball_court: '#CBD5E1',
      court_marking_zone: '#FACC15',
      court_key_box: '#EA580C',
      court_center_circle: '#0284C7',
      court_circle: '#0284C7',
    };
    areaFeatures.push({
      type: 'Feature',
      id: a.id,
      geometry: { type: 'Polygon', coordinates: [ring] },
      properties: { id: a.id, kind: a.kind, color: colorMap[a.kind] ?? a.color ?? '#A7F3D0' },
    });
  }

  if (scene.amphi) {
    const [cx, cy] = scene.amphi.centerM;
    const rOuter = scene.amphi.radius;
    const steps = 28;
    const outerRing: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      outerRing.push(toLL([cx + rOuter * Math.cos(th), cy + rOuter * Math.sin(th)]));
    }
    areaFeatures.push({
      type: 'Feature',
      id: 'josarena-amphi-outer',
      geometry: { type: 'Polygon', coordinates: [outerRing] },
      properties: { id: 'josarena-amphi-outer', kind: 'amphitheatre', color: '#F8F7F2' },
    });
  }

  const trackRing = scene.areas?.find((area) => area.kind === 'running_track')?.polygonM;
  const isInsideTrack = (point: [number, number]) => {
    if (!trackRing || trackRing.length < 3) return false;
    let inside = false;
    for (let i = 0, j = trackRing.length - 1; i < trackRing.length; j = i++) {
      const [xi, yi] = trackRing[i];
      const [xj, yj] = trackRing[j];
      if ((yi > point[1]) !== (yj > point[1]) && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  };
  const segmentsIntersect = (a: [number, number], b: [number, number], c: [number, number], d: [number, number]) => {
    const orient = (p: [number, number], q: [number, number], r: [number, number]) =>
      (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
    return (o1 > 0) !== (o2 > 0) && (o3 > 0) !== (o4 > 0);
  };
  const crossesTrackBoundary = (from: [number, number], to: [number, number]) => {
    if (!trackRing || trackRing.length < 3) return false;
    return trackRing.some((point, index) => segmentsIntersect(from, to, point, trackRing[(index + 1) % trackRing.length]));
  };
  const roadFeatures = (scene.roads ?? []).flatMap((road, roadIndex) => {
    if (road.pointsM.length < 2) return [];
    const chunks: Array<Array<[number, number]>> = [];
    let chunk: Array<[number, number]> = [];
    const flush = () => {
      if (chunk.length >= 2) chunks.push(chunk);
      chunk = [];
    };

    for (let i = 1; i < road.pointsM.length; i++) {
      const from = road.pointsM[i - 1];
      const to = road.pointsM[i];
      const midpoint: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
      const crossesTrack = isInsideTrack(from) || isInsideTrack(to) || isInsideTrack(midpoint) || crossesTrackBoundary(from, to);
      if (crossesTrack) {
        flush();
        if (!isInsideTrack(to)) chunk = [to];
        continue;
      }
      if (chunk.length === 0) chunk.push(from);
      chunk.push(to);
    }
    flush();

    return chunks.map((points, chunkIndex) => ({
      type: 'Feature' as const,
      id: `road-${roadIndex}-${chunkIndex}`,
      geometry: { type: 'LineString' as const, coordinates: points.map(toLL) },
      properties: {
        name: road.name ?? '',
        kind: road.highway,
        pedestrian: Boolean(road.isPedestrian),
        width: road.width ?? (road.isPedestrian ? 2.5 : 5.5),
      },
    }));
  });

  const markFeatures = (scene.marks ?? [])
    .filter((m) => m.pointsM.length >= 2)
    .map((m, idx) => ({
      type: 'Feature' as const,
      id: `mark-${idx}`,
      geometry: { type: 'LineString' as const, coordinates: m.pointsM.map(toLL) },
      properties: { color: m.color ?? '#FFFFFF' },
    }));

  return {
    areasFc: { type: 'FeatureCollection', features: areaFeatures },
    roadsFc: { type: 'FeatureCollection', features: roadFeatures },
    marksFc: { type: 'FeatureCollection', features: markFeatures },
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
          'background-color': theme === 'dark' ? '#0F172A' : '#E3EED6',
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
