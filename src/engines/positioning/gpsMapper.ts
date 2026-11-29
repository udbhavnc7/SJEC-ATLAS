import type { LngLat, RouteNode } from '../../types/atlas';
import type { UserPositionState } from '../../types/navigation';
import { haversineMeters } from '../geo/haversine';
import { SJEC_CAMPUS_BOUNDS, applyOutdoorGpsReading } from './confidenceMachine';

export interface GpsFix extends LngLat {
  accuracyMeters: number;
  timestamp?: number;
}

export interface NearestOutdoorNode {
  node: RouteNode;
  distanceMeters: number;
}

export interface GpsSnapResult {
  isOnCampus: boolean;
  confidence: 'estimated' | 'unavailable';
  message: string;
  nearestOutdoorNode: RouteNode | null;
  distanceToNearestNodeMeters: number | null;
  snapped: boolean;
}

/** Above this accuracy radius GPS is too vague to snap to a path node. */
export const GPS_MAX_ACCURACY_FOR_SNAP_METERS = 35;
/** Above this accuracy radius the reading is treated as unusable. */
export const GPS_POOR_ACCURACY_METERS = 60;
/** Maximum distance from a path node for an honest "near <node>" snap. */
export const GPS_MAX_SNAP_DISTANCE_METERS = 40;

export function isWithinCampusBounds(coords: LngLat): boolean {
  return (
    coords.lat >= SJEC_CAMPUS_BOUNDS.minLat &&
    coords.lat <= SJEC_CAMPUS_BOUNDS.maxLat &&
    coords.lng >= SJEC_CAMPUS_BOUNDS.minLng &&
    coords.lng <= SJEC_CAMPUS_BOUNDS.maxLng
  );
}

/**
 * Finds the nearest *outdoor* route node. Indoor nodes are deliberately never
 * returned: GPS cannot resolve a floor, so pretending it can would be
 * dishonest.
 */
export function findNearestOutdoorNode(
  coords: LngLat,
  nodes: RouteNode[]
): NearestOutdoorNode | null {
  let best: NearestOutdoorNode | null = null;

  for (const node of nodes) {
    if (node.environment !== 'outdoor' || !node.coordinates) continue;
    const distanceMeters = haversineMeters(coords, node.coordinates);
    if (!best || distanceMeters < best.distanceMeters) {
      best = { node, distanceMeters };
    }
  }

  return best;
}

/**
 * Maps a raw browser geolocation fix onto a truthful position state.
 *
 * Honesty rules:
 * - Outside the SJEC bounding box → `unavailable` with an explicit message.
 * - Poor accuracy → `unavailable`; never rendered as a crisp dot.
 * - Indoor floors are never inferred from GPS.
 * - Snapping only happens when accuracy is good AND a surveyed outdoor node is
 *   close; otherwise the raw coordinates are kept as an `estimated` position.
 */
export function mapGpsFixToPosition(
  fix: GpsFix,
  nodes: RouteNode[]
): { state: UserPositionState; snap: GpsSnapResult } {
  const { state } = applyOutdoorGpsReading(fix, fix.accuracyMeters);
  const isOnCampus = isWithinCampusBounds(fix);

  if (!isOnCampus) {
    return {
      state: {
        ...state,
        confidence: 'unavailable',
        source: 'gps',
        nodeId: undefined,
        buildingId: undefined,
        floorId: undefined,
      },
      snap: {
        isOnCampus: false,
        confidence: 'unavailable',
        message:
          'You appear to be outside SJEC campus. Pick a starting point manually or scan a QR checkpoint.',
        nearestOutdoorNode: null,
        distanceToNearestNodeMeters: null,
        snapped: false,
      },
    };
  }

  if (fix.accuracyMeters > GPS_POOR_ACCURACY_METERS) {
    return {
      state: {
        ...state,
        confidence: 'unavailable',
        source: 'gps',
        nodeId: undefined,
      },
      snap: {
        isOnCampus: true,
        confidence: 'unavailable',
        message: `GPS accuracy is too low to use (±${Math.round(fix.accuracyMeters)} m). Pick a starting point manually.`,
        nearestOutdoorNode: null,
        distanceToNearestNodeMeters: null,
        snapped: false,
      },
    };
  }

  const nearest = findNearestOutdoorNode(fix, nodes);
  const canSnap =
    nearest !== null &&
    fix.accuracyMeters <= GPS_MAX_ACCURACY_FOR_SNAP_METERS &&
    nearest.distanceMeters <= GPS_MAX_SNAP_DISTANCE_METERS;

  if (canSnap && nearest) {
    return {
      state: {
        ...state,
        confidence: 'estimated',
        source: 'gps',
        nodeId: nearest.node.id,
        buildingId: nearest.node.buildingId,
        floorId: undefined,
        coordinates: fix,
        accuracyMeters: fix.accuracyMeters,
      },
      snap: {
        isOnCampus: true,
        confidence: 'estimated',
        message: `Estimated near ${nearest.node.label} (±${Math.round(fix.accuracyMeters)} m). Scan a QR checkpoint to confirm.`,
        nearestOutdoorNode: nearest.node,
        distanceToNearestNodeMeters: Math.round(nearest.distanceMeters),
        snapped: true,
      },
    };
  }

  const accuracyNote =
    fix.accuracyMeters > GPS_MAX_ACCURACY_FOR_SNAP_METERS
      ? `GPS accuracy is low (±${Math.round(fix.accuracyMeters)} m).`
      : 'No surveyed path node is close enough to snap to.';

  return {
    state: {
      ...state,
      confidence: 'estimated',
      source: 'gps',
      nodeId: undefined,
      coordinates: fix,
      accuracyMeters: fix.accuracyMeters,
    },
    snap: {
      isOnCampus: true,
      confidence: 'estimated',
      message: `${accuracyNote} Pick a starting point or scan a QR checkpoint for a confirmed position.`,
      nearestOutdoorNode: nearest?.node ?? null,
      distanceToNearestNodeMeters: nearest ? Math.round(nearest.distanceMeters) : null,
      snapped: false,
    },
  };
}
