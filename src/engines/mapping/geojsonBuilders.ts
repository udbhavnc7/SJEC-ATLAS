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
  buildings?: Array<{
    id: string;
    polygonM: Array<[number, number]>;
  }>;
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

type CampusPointM = [number, number];

function pointInRing(point: CampusPointM, ring: CampusPointM[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > point[1]) !== (yj > point[1]) && point[0] < ((xj - xi) * (point[1] - yi)) / ((yj - yi) || 1e-9) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function segmentIntersectionParameter(a: CampusPointM, b: CampusPointM, c: CampusPointM, d: CampusPointM): number | null {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const cross = rx * sy - ry * sx;
  if (Math.abs(cross) < 1e-8) return null;
  const qx = c[0] - a[0];
  const qy = c[1] - a[1];
  const t = (qx * sy - qy * sx) / cross;
  const u = (qx * ry - qy * rx) / cross;
  return t >= -1e-8 && t <= 1 + 1e-8 && u >= -1e-8 && u <= 1 + 1e-8
    ? Math.max(0, Math.min(1, t))
    : null;
}

function clipRoadToCampus(scene: CampusSceneJsonPayload, points: CampusPointM[]): CampusPointM[][] {
  const boundary = scene.boundaryM;
  const protectedAreas = (scene.areas ?? [])
    .filter((area) => area.kind === 'running_track' || area.kind === 'football_pitch')
    .map((area) => area.polygonM);
  const buildingFootprints = (scene.buildings ?? [])
    .filter((building) => building.id !== 'bldg-main-gate')
    .map((building) => building.polygonM);
  const arena = scene.amphi
    ? Array.from({ length: 64 }, (_, index) => {
        const angle = (index / 64) * Math.PI * 2;
        return [scene.amphi!.centerM[0] + Math.cos(angle) * scene.amphi!.radius, scene.amphi!.centerM[1] + Math.sin(angle) * scene.amphi!.radius] as CampusPointM;
      })
    : [];
  const obstacles = [...protectedAreas, ...buildingFootprints, ...(arena.length ? [arena] : [])];
  const chunks: CampusPointM[][] = [];
  let chunk: CampusPointM[] = [];
  const flush = () => {
    const length = chunk.slice(1).reduce((sum, point, index) => {
      const previous = chunk[index];
      return sum + Math.hypot(point[0] - previous[0], point[1] - previous[1]);
    }, 0);
    if (chunk.length >= 2 && length >= 4.5) chunks.push(chunk);
    chunk = [];
  };

  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1];
    const to = points[index];
    const parameters = [0, 1];
    for (const ring of [...(boundary?.length ? [boundary] : []), ...obstacles]) {
      for (let edge = 0; edge < ring.length; edge++) {
        const t = segmentIntersectionParameter(from, to, ring[edge], ring[(edge + 1) % ring.length]);
        if (t !== null) parameters.push(t);
      }
    }
    parameters.sort((a, b) => a - b);
    const unique = parameters.filter((value, i) => i === 0 || Math.abs(value - parameters[i - 1]) > 1e-6);

    for (let i = 1; i < unique.length; i++) {
      const t0 = unique[i - 1];
      const t1 = unique[i];
      if (t1 - t0 < 1e-6) continue;
      const midpointT = (t0 + t1) * 0.5;
      const midpoint: CampusPointM = [from[0] + (to[0] - from[0]) * midpointT, from[1] + (to[1] - from[1]) * midpointT];
      const insideCampus = !boundary?.length || pointInRing(midpoint, boundary);
      const blocked = obstacles.some((ring) => pointInRing(midpoint, ring));
      if (!insideCampus || blocked) {
        flush();
        continue;
      }

      const start: CampusPointM = [from[0] + (to[0] - from[0]) * t0, from[1] + (to[1] - from[1]) * t0];
      const end: CampusPointM = [from[0] + (to[0] - from[0]) * t1, from[1] + (to[1] - from[1]) * t1];
      if (!chunk.length) chunk.push(start);
      else {
        const last = chunk[chunk.length - 1];
        if (Math.hypot(last[0] - start[0], last[1] - start[1]) > 0.1) {
          flush();
          chunk.push(start);
        }
      }
      const last = chunk[chunk.length - 1];
      if (Math.hypot(last[0] - end[0], last[1] - end[1]) > 0.1) chunk.push(end);
    }
  }
  flush();
  return chunks;
}

export interface ClippedCampusRoad {
  name: string;
  highway: string;
  width: number;
  pedestrian: boolean;
  pointsM: CampusPointM[];
}

export function getClippedCampusRoads(scene: CampusSceneJsonPayload): ClippedCampusRoad[] {
  return (scene.roads ?? []).flatMap((road) => {
    if (road.pointsM.length < 2) return [];
    const pedestrian = Boolean(road.isPedestrian) || ['footway', 'path', 'pedestrian', 'steps'].includes(road.highway);
    return clipRoadToCampus(scene, road.pointsM).map((pointsM) => ({
      name: road.name ?? '',
      highway: road.highway,
      width: road.width ?? (pedestrian ? 2.5 : 5.5),
      pedestrian,
      pointsM,
    }));
  });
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

  const roadFeatures = getClippedCampusRoads(scene).map((road, roadIndex) => ({
      type: 'Feature' as const,
      id: `road-${roadIndex}`,
      geometry: { type: 'LineString' as const, coordinates: road.pointsM.map(toLL) },
      properties: {
        name: road.name,
        kind: road.highway,
        pedestrian: road.pedestrian,
        width: road.width,
      },
    }));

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
