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
    roofColor: string;
    darkRoofColor: string;
    labelPriority: number;
  }
> {
  const getBuildingColors = (id: string): { light: string; dark: string; priority: number } => {
    if (id === 'bld-ab3') return { light: '#CEC5B3', dark: '#5B6472', priority: 1 };
    if (id === 'bld-admin') return { light: '#DDD2BC', dark: '#6E695C', priority: 1 };
    if (id === 'bld-chapel') return { light: '#EDE8DF', dark: '#7C7A74', priority: 2 };
    if (id === 'bld-substation') return { light: '#5D6E7E', dark: '#3D4B59', priority: 3 };
    if (id === 'bld-mech-workshop') return { light: '#3A6B52', dark: '#274E3B', priority: 2 };
    if (id === 'bld-cafeteria' || id === 'bld-lassi-mech') return { light: '#CE7748', dark: '#9B5633', priority: 2 };
    if (id === 'bld-ab1' || id === 'bld-ab2' || id === 'bld-ab4') return { light: '#B45B42', dark: '#884330', priority: 1 };
    if (id === 'bld-gents-hostel' || id === 'bld-girls-hostel') return { light: '#B86248', dark: '#8A4834', priority: 2 };
    return { light: '#C06E4F', dark: '#8D4F38', priority: 3 };
  };

  return {
    type: 'FeatureCollection',
    features: buildings.filter((b) => !hiddenMapBuildingIds.has(b.id)).map((b) => {
      const ring = b.footprintPolygon?.length
        ? b.footprintPolygon.map((p) => [p.lng, p.lat])
        : fallbackBoxAround(b.center);
      // Ground/mezzanine records are selectable indoor levels, not extra storeys.
      const estimatedLevels = b.storeyCount ?? Math.max(1, b.floorIds.length);
      const colors = getBuildingColors(b.id);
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
          roofColor: colors.light,
          darkRoofColor: colors.dark,
          labelPriority: colors.priority,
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
    /** Stage facing direction in degrees; the renderer uses it for the backstage wall. */
    stageDirDeg?: number;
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

/**
 * A point where two or more clipped road polylines meet after welding.
 * Renderers draw a small asphalt/paver patch here so intersecting ribbons
 * read as one continuous junction instead of overlapping end caps.
 */
export interface CampusRoadJunction {
  x: number;
  northing: number;
  /** Largest half-width among the roads meeting at this junction. */
  halfWidth: number;
  pedestrian: boolean;
}

export interface CampusRoadNetwork {
  roads: ClippedCampusRoad[];
  junctions: CampusRoadJunction[];
}

/** Endpoint snap tolerance: OSM ways that meet within this distance weld together.
 * Kept below the ~8.5 m separating the two distinct junctions west of AB-I so
 * real, separately-noded intersections never collapse into each other. */
const ROAD_WELD_TOLERANCE_M = 8;
/** Chunks shorter than this are clipping debris, not roads. */
const ROAD_MIN_CHUNK_M = 6;
/** Two chunks at a shared point whose directions differ by less than this merge. */
const ROAD_MERGE_MAX_ANGLE_RAD = (40 * Math.PI) / 180;

function polylineLengthM(points: CampusPointM[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index++) {
    length += Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]);
  }
  return length;
}

function sceneObstacleRings(scene: CampusSceneJsonPayload): CampusPointM[][] {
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
  return [...protectedAreas, ...buildingFootprints, ...(arena.length ? [arena] : [])];
}

function dedupePoints(points: CampusPointM[]): CampusPointM[] {
  const out: CampusPointM[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 0.05) out.push(point);
  }
  return out;
}

/**
 * After welding an endpoint to `target`, remove the short hairpin that folds
 * back when the target coincides with one of the road's own nearby vertices
 * (mutual snaps can pin an endpoint past its neighbour point). Only vertices
 * within a few positions of the welded end are considered so real loop roads
 * that return to their start are never truncated.
 */
function trimHairpinAt(points: CampusPointM[], index: 0 | 1, target: CampusPointM): CampusPointM[] {
  if (points.length < 3) return points;
  const step = index === 0 ? 1 : -1;
  const farEnd = index === 0 ? points.length - 1 : 0;
  const scanEnd = index === 0 ? Math.min(points.length - 2, 3) : Math.max(1, points.length - 4);
  for (let i = index === 0 ? 1 : points.length - 2; index === 0 ? i <= scanEnd : i >= scanEnd; i += step) {
    if (i === farEnd) break;
    if (Math.hypot(points[i][0] - target[0], points[i][1] - target[1]) < 0.06) {
      const trimmed = index === 0 ? points.slice(i) : points.slice(0, i + 1);
      if (trimmed.length >= 2) return trimmed;
    }
  }
  return points;
}

/**
 * Turns the clipped OSM ways into a connected road network:
 * 1. drops sub-6 m clipping slivers,
 * 2. welds endpoints that land within 9 m of each other (OSM ways split
 *    across tiles or noded slightly apart become real junctions),
 * 3. merges ways that merely continue each other (same width class,
 *    direction within 40°) so centerline markings flow through,
 * 4. reports junction points for renderers to patch.
 *
 * Snapping never moves an endpoint into a building footprint, sports ground,
 * or the amphitheatre — if a cluster centroid is blocked the closest clear
 * member point wins, and a fully blocked cluster keeps its original points.
 */
export function getCampusRoadNetwork(scene: CampusSceneJsonPayload): CampusRoadNetwork {
  const obstacles = sceneObstacleRings(scene);
  const rawChunks: ClippedCampusRoad[] = [];
  for (const road of scene.roads ?? []) {
    if (road.pointsM.length < 2) continue;
    const pedestrian = Boolean(road.isPedestrian) || ['footway', 'path', 'pedestrian', 'steps'].includes(road.highway);
    for (const pointsM of clipRoadToCampus(scene, road.pointsM)) {
      const chunk: ClippedCampusRoad = {
        name: road.name ?? '',
        highway: road.highway,
        width: road.width ?? (pedestrian ? 2.5 : 5.5),
        pedestrian,
        pointsM,
      };
      if (polylineLengthM(chunk.pointsM) >= ROAD_MIN_CHUNK_M) rawChunks.push(chunk);
    }
  }

  // ---- 1. cluster all chunk endpoints within the weld tolerance ----
  interface EndpointRef { chunk: ClippedCampusRoad; index: 0 | 1; pt: CampusPointM; }
  const endpoints: EndpointRef[] = [];
  rawChunks.forEach((chunk) => {
    endpoints.push({ chunk, index: 0, pt: chunk.pointsM[0] });
    endpoints.push({ chunk, index: 1, pt: chunk.pointsM[chunk.pointsM.length - 1] });
  });

  const parent = endpoints.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  for (let i = 0; i < endpoints.length; i++) {
    for (let j = i + 1; j < endpoints.length; j++) {
      const a = endpoints[i].pt;
      const b = endpoints[j].pt;
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= ROAD_WELD_TOLERANCE_M) union(i, j);
    }
  }
  const clusters = new Map<number, EndpointRef[]>();
  for (let i = 0; i < endpoints.length; i++) {
    const root = find(i);
    const list = clusters.get(root) ?? [];
    list.push(endpoints[i]);
    clusters.set(root, list);
  }

  const snapTarget = (members: EndpointRef[]): CampusPointM | null => {
    if (members.length < 2) return null;
    const cx = members.reduce((sum, m) => sum + m.pt[0], 0) / members.length;
    const cy = members.reduce((sum, m) => sum + m.pt[1], 0) / members.length;
    const centroid: CampusPointM = [cx, cy];
    if (!obstacles.some((ring) => pointInRing(centroid, ring))) return centroid;
    // Centroid is blocked (cluster hugs a wall): fall back to the first clear member.
    for (const member of members) {
      if (!obstacles.some((ring) => pointInRing(member.pt, ring))) return member.pt;
    }
    return null;
  };

  for (const members of clusters.values()) {
    const target = snapTarget(members);
    if (!target) continue;
    for (const member of members) {
      const chunk = member.chunk;
      const idx = member.index === 0 ? 0 : chunk.pointsM.length - 1;
      chunk.pointsM[idx] = [target[0], target[1]];
      chunk.pointsM = trimHairpinAt(chunk.pointsM, member.index, target);
    }
  }
  for (const chunk of rawChunks) chunk.pointsM = dedupePoints(chunk.pointsM);
  let welded = rawChunks.filter((chunk) => chunk.pointsM.length >= 2);

  // ---- 2. snap dangling endpoints onto other roads' segments (T junctions) ----
  // An OSM service way often ends a few metres short of the road it serves.
  // Project such endpoints onto the nearest clear host segment and weld them:
  // endpoints that already coincide with a host vertex weld onto that vertex,
  // interior projections split the host road so all arms share a junction.
  interface JunctionAccumulator {
    x: number;
    northing: number;
    halfWidth: number;
    roads: number;
    vehicleRoads: number;
  }
  const junctionAcc = new Map<string, JunctionAccumulator>();
  const recordJunction = (pt: CampusPointM, own: ClippedCampusRoad, host: ClippedCampusRoad) => {
    const key = `${pt[0].toFixed(2)},${pt[1].toFixed(2)}`;
    const existing = junctionAcc.get(key);
    if (existing) {
      existing.roads += 1;
      existing.halfWidth = Math.max(existing.halfWidth, own.width / 2, host.width / 2);
      if (!own.pedestrian) existing.vehicleRoads += 1;
    } else {
      junctionAcc.set(key, {
        x: pt[0],
        northing: pt[1],
        halfWidth: Math.max(1.6, own.width / 2, host.width / 2),
        roads: 2,
        vehicleRoads: (own.pedestrian ? 0 : 1) + (host.pedestrian ? 0 : 1),
      });
    }
  };

  for (const member of endpoints) {
    const own = member.chunk;
    if (!welded.includes(own)) continue;
    const ownPoint = member.index === 0 ? own.pointsM[0] : own.pointsM[own.pointsM.length - 1];
    let best: { host: ClippedCampusRoad; t: number; seg: number; pt: CampusPointM; dist: number } | null = null;
    for (const host of welded) {
      if (host === own) continue;
      for (let seg = 0; seg < host.pointsM.length - 1; seg++) {
        const a = host.pointsM[seg];
        const b = host.pointsM[seg + 1];
        const sx = b[0] - a[0];
        const sy = b[1] - a[1];
        const lenSq = sx * sx + sy * sy || 1e-9;
        let t = ((ownPoint[0] - a[0]) * sx + (ownPoint[1] - a[1]) * sy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const proj: CampusPointM = [a[0] + sx * t, a[1] + sy * t];
        const dist = Math.hypot(proj[0] - ownPoint[0], proj[1] - ownPoint[1]);
        if (dist > ROAD_WELD_TOLERANCE_M) continue;
        if (best && dist >= best.dist) continue;
        if (obstacles.some((ring) => pointInRing(proj, ring))) continue;
        best = { host, t, seg, pt: proj, dist };
      }
    }
    if (!best) continue;
    const { host, t, seg } = best;
    // t of 0 or 1 means the endpoint coincides with an existing host vertex:
    // weld onto it directly. Only interior projections split the host road.
    let target: CampusPointM;
    if (t <= 0) {
      target = host.pointsM[seg];
    } else if (t >= 1) {
      target = host.pointsM[seg + 1];
    } else {
      host.pointsM.splice(seg + 1, 0, [best.pt[0], best.pt[1]]);
      target = host.pointsM[seg + 1];
    }
    const idx = member.index === 0 ? 0 : own.pointsM.length - 1;
    own.pointsM[idx] = [target[0], target[1]];
    own.pointsM = trimHairpinAt(own.pointsM, member.index, target);
    recordJunction(target, own, host);
  }
  welded = welded.map((chunk) => ({ ...chunk, pointsM: dedupePoints(chunk.pointsM) })).filter((chunk) => chunk.pointsM.length >= 2);

  // ---- 3. drop orphan stubs: no junction, not a driveway apron, both ends adrift ----
  const distToAnyBuilding = (pt: CampusPointM): number => {
    let min = Number.POSITIVE_INFINITY;
    for (const building of scene.buildings ?? []) {
      if (building.id === 'bldg-main-gate') continue;
      const ring = building.polygonM;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        const sx = b[0] - a[0];
        const sy = b[1] - a[1];
        const lenSq = sx * sx + sy * sy || 1e-9;
        let t = ((pt[0] - a[0]) * sx + (pt[1] - a[1]) * sy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        min = Math.min(min, Math.hypot(pt[0] - (a[0] + sx * t), pt[1] - (a[1] + sy * t)));
      }
    }
    return min;
  };
  const touchesJunction = (pt: CampusPointM): boolean => {
    for (const junction of junctionAcc.values()) {
      if (Math.hypot(junction.x - pt[0], junction.northing - pt[1]) < 2.5) return true;
    }
    return false;
  };
  welded = welded.filter((chunk) => {
    const first = chunk.pointsM[0];
    const last = chunk.pointsM[chunk.pointsM.length - 1];
    const firstOk = touchesJunction(first) || distToAnyBuilding(first) < 8.5;
    const lastOk = touchesJunction(last) || distToAnyBuilding(last) < 8.5;
    if (firstOk || lastOk) return true;
    // Both ends adrift: keep only if it reads as a real standalone lane (long enough
    // and genuinely isolated rather than a clipping leftover).
    return polylineLengthM(chunk.pointsM) >= 55;
  });

  // ---- 4. merge ways that just continue each other ----
  const directionAt = (chunk: ClippedCampusRoad, end: 0 | 1): [number, number] => {
    const pts = chunk.pointsM;
    if (end === 0) {
      return [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]];
    }
    const n = pts.length;
    return [pts[n - 1][0] - pts[n - 2][0], pts[n - 1][1] - pts[n - 2][1]];
  };
  const normalize = (v: [number, number]): [number, number] => {
    const len = Math.hypot(v[0], v[1]) || 1;
    return [v[0] / len, v[1] / len];
  };

  let merged = true;
  let roads = welded;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < roads.length; i++) {
      for (let j = 0; j < roads.length; j++) {
        if (i === j) continue;
        const a = roads[i];
        const b = roads[j];
        if (a.pedestrian !== b.pedestrian) continue;
        if (Math.abs(a.width - b.width) > 2.2) continue;
        const aEnd = a.pointsM[a.pointsM.length - 1];
        const bStart = b.pointsM[0];
        if (Math.hypot(aEnd[0] - bStart[0], aEnd[1] - bStart[1]) > 0.06) continue;
        const dirA = normalize(directionAt(a, 1));
        const dirB = normalize(directionAt(b, 0));
        const dot = dirA[0] * dirB[0] + dirA[1] * dirB[1];
        if (dot < Math.cos(ROAD_MERGE_MAX_ANGLE_RAD)) continue;
        roads = roads.filter((_, idx) => idx !== i && idx !== j);
        roads.push({
          name: a.name || b.name,
          highway: a.highway,
          width: Math.max(a.width, b.width),
          pedestrian: a.pedestrian,
          pointsM: dedupePoints([...a.pointsM, ...b.pointsM.slice(1)]),
        });
        merged = true;
        break outer;
      }
    }
  }

  // ---- 5. finalize junctions: welded endpoint clusters + segment snaps ----
  const junctions: CampusRoadJunction[] = [];
  for (const accumulator of junctionAcc.values()) {
    if (accumulator.roads < 2) continue;
    junctions.push({
      x: accumulator.x,
      northing: accumulator.northing,
      halfWidth: Math.max(accumulator.halfWidth, 1.6),
      pedestrian: accumulator.vehicleRoads === 0,
    });
  }
  // Endpoint-to-endpoint clusters welded earlier also count as junctions,
  // placed at the chunk's CURRENT endpoint (welding may have moved it).
  for (const members of clusters.values()) {
    if (members.length < 2) continue;
    const first = members[0];
    const target =
      first.index === 0 ? first.chunk.pointsM[0] : first.chunk.pointsM[first.chunk.pointsM.length - 1];
    if (junctions.some((j) => Math.hypot(j.x - target[0], j.northing - target[1]) < 2.5)) continue;
    const widths = members.map((m) => m.chunk.width);
    const vehicleRoads = members.filter((m) => !m.chunk.pedestrian).length;
    junctions.push({
      x: target[0],
      northing: target[1],
      halfWidth: Math.max(1.6, ...widths.map((w) => w / 2)),
      pedestrian: vehicleRoads === 0,
    });
  }

  return { roads, junctions };
}

export function getClippedCampusRoads(scene: CampusSceneJsonPayload): ClippedCampusRoad[] {
  return getCampusRoadNetwork(scene).roads;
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

  // Vehicles first, pedestrian walks last: when a service road and a walk
  // share a corridor the white tile walk must win instead of a black stripe.
  const roadFeatures = getClippedCampusRoads(scene)
    .slice()
    .sort((a, b) => Number(a.pedestrian) - Number(b.pedestrian))
    .map((road, roadIndex) => ({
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
