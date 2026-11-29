import type { LngLat, RouteNode, SvgPoint } from '../../types/atlas';
import type { ComputedRoute } from '../../types/navigation';

export interface OutdoorRouteFeatureProperties {
  preference: ComputedRoute['preference'];
  segmentIndex: number;
  distanceMeters: number;
  isVerifiedCovered: boolean;
  hasUnverifiedSegments: boolean;
}

export interface OutdoorRouteFeature {
  type: 'Feature';
  id: string;
  geometry: {
    type: 'LineString';
    coordinates: Array<[number, number]>;
  };
  properties: OutdoorRouteFeatureProperties;
}

export interface OutdoorRouteFeatureCollection {
  type: 'FeatureCollection';
  features: OutdoorRouteFeature[];
}

export interface IndoorRouteOverlay {
  buildingId: string;
  floorId: string;
  points: SvgPoint[];
  /** 1-based route step indices covered by this overlay. */
  stepIndices: number[];
  distanceMeters: number;
  startsAtEntrance: boolean;
  endsAtDestination: boolean;
  /** True when a node on this floor lacked `svgPoint`, so the line is partial. */
  hasIncompleteGeometry: boolean;
}

interface OutdoorRun {
  coordinates: Array<[number, number]>;
  distanceMeters: number;
  stepIndices: number[];
}

function distanceBetween(a: LngLat, b: LngLat): number {
  // Small local approximation is enough for display metadata; the routing
  // engine owns the authoritative surveyed distances.
  const metersPerDegreeLat = 111_320;
  const metersPerDegreeLng =
    metersPerDegreeLat * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.hypot(
    (b.lat - a.lat) * metersPerDegreeLat,
    (b.lng - a.lng) * metersPerDegreeLng
  );
}

/**
 * Builds MapLibre-ready GeoJSON for the outdoor legs of a computed route.
 * Contiguous outdoor nodes become one LineString; if a route exits and
 * re-enters buildings, multiple features are emitted (never a misleading
 * straight line through a building).
 */
export function buildRouteGeoJson(
  route: ComputedRoute,
  nodes: RouteNode[]
): OutdoorRouteFeatureCollection {
  if (route.status !== 'ok' || route.nodeIds.length < 2) {
    return { type: 'FeatureCollection', features: [] };
  }

  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const runs: OutdoorRun[] = [];
  let current: OutdoorRun | null = null;

  const flush = () => {
    if (current && current.coordinates.length >= 2) runs.push(current);
    current = null;
  };

  for (let index = 0; index < route.nodeIds.length; index += 1) {
    const node = nodeMap.get(route.nodeIds[index]);
    const stepIndex = index + 1;

    if (!node || node.environment !== 'outdoor' || !node.coordinates) {
      flush();
      continue;
    }

    if (!current) {
      current = { coordinates: [], distanceMeters: 0, stepIndices: [] };
    }

    const previous = current.coordinates.at(-1);
    if (previous) {
      current.distanceMeters += distanceBetween(
        { lng: previous[0], lat: previous[1] },
        node.coordinates
      );
    }

    current.coordinates.push([node.coordinates.lng, node.coordinates.lat]);
    if (stepIndex <= route.steps.length) current.stepIndices.push(stepIndex);
  }
  flush();

  const features: OutdoorRouteFeature[] = runs.map((run, index) => ({
    type: 'Feature',
    id: `route-outdoor-${index}`,
    geometry: {
      type: 'LineString',
      coordinates: run.coordinates,
    },
    properties: {
      preference: route.preference,
      segmentIndex: index,
      distanceMeters: Math.round(run.distanceMeters),
      isVerifiedCovered: route.isVerifiedCovered,
      hasUnverifiedSegments: route.hasUnverifiedSegments,
    },
  }));

  return { type: 'FeatureCollection', features };
}

/**
 * Splits the indoor portion of a route into one polyline per floor, in SVG
 * coordinate space, so `SvgFloorViewer` can render an exact overlay.
 *
 * Stair/lift transitions naturally end one floor's polyline and begin the
 * next floor's polyline at the corresponding landing node.
 */
export function buildIndoorRouteOverlays(
  route: ComputedRoute,
  nodes: RouteNode[]
): IndoorRouteOverlay[] {
  if (route.status !== 'ok') return [];

  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const overlays: IndoorRouteOverlay[] = [];

  let current: IndoorRouteOverlay | null = null;
  let incomplete = false;

  const flush = () => {
    if (current && current.points.length > 0) {
      current.hasIncompleteGeometry = incomplete;
      overlays.push(current);
    }
    current = null;
    incomplete = false;
  };

  for (let index = 0; index < route.nodeIds.length; index += 1) {
    const node = nodeMap.get(route.nodeIds[index]);
    const stepIndex = index + 1;

    if (!node || node.environment !== 'indoor' || !node.buildingId || !node.floorId) {
      flush();
      continue;
    }

    if (
      !current ||
      current.floorId !== node.floorId ||
      current.buildingId !== node.buildingId
    ) {
      flush();
      current = {
        buildingId: node.buildingId,
        floorId: node.floorId,
        points: [],
        stepIndices: [],
        distanceMeters: 0,
        startsAtEntrance:
          node.type === 'building_entrance' ||
          nodeMap.get(route.nodeIds[index - 1] ?? '')?.type === 'building_entrance',
        endsAtDestination: false,
        hasIncompleteGeometry: false,
      };
    }

    if (!node.svgPoint) {
      incomplete = true;
      continue;
    }

    current.points.push(node.svgPoint);
    if (stepIndex <= route.steps.length) {
      current.stepIndices.push(stepIndex);
      current.distanceMeters += route.steps[stepIndex - 1].distanceMeters;
    }
  }
  flush();

  const destinationNode = nodeMap.get(route.destinationNodeId);
  if (destinationNode?.floorId) {
    const last = overlays.at(-1);
    if (last && last.floorId === destinationNode.floorId) {
      last.endsAtDestination = true;
    }
  }

  return overlays;
}

export function getIndoorRouteOverlayForFloor(
  route: ComputedRoute,
  nodes: RouteNode[],
  floorId: string
): IndoorRouteOverlay | null {
  return buildIndoorRouteOverlays(route, nodes).find((overlay) => overlay.floorId === floorId) ?? null;
}

/**
 * Bounding box for `map.fitBounds`. Returns `null` when the route has no
 * outdoor coordinates (fully indoor route).
 */
export function buildRouteBounds(
  route: ComputedRoute,
  nodes: RouteNode[]
): [[number, number], [number, number]] | null {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const coordinates = route.nodeIds
    .map((nodeId) => nodeMap.get(nodeId)?.coordinates)
    .filter((coords): coords is LngLat => Boolean(coords));

  if (coordinates.length === 0) return null;

  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  for (const coords of coordinates) {
    minLng = Math.min(minLng, coords.lng);
    minLat = Math.min(minLat, coords.lat);
    maxLng = Math.max(maxLng, coords.lng);
    maxLat = Math.max(maxLat, coords.lat);
  }

  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

/**
 * Returns the ordered list of floors a route visits, de-duplicated, for the
 * `Outdoor -> AB-III Ground -> AB-III Floor 5` segment switcher.
 */
export function getRouteFloorSequence(
  route: ComputedRoute,
  nodes: RouteNode[]
): Array<{ buildingId: string; floorId: string }> {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const sequence: Array<{ buildingId: string; floorId: string }> = [];
  const seen = new Set<string>();

  for (const nodeId of route.nodeIds) {
    const node = nodeMap.get(nodeId);
    if (!node?.buildingId || !node.floorId) continue;
    const key = `${node.buildingId}:${node.floorId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    sequence.push({ buildingId: node.buildingId, floorId: node.floorId });
  }

  return sequence;
}
