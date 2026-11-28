import type { LngLat, RouteNode } from '../../types/atlas';
import type { UserPositionState } from '../../types/navigation';

export const SJEC_CAMPUS_BOUNDS = {
  minLat: 12.905,
  maxLat: 12.916,
  minLng: 74.893,
  maxLng: 74.904,
};

export function createUnavailablePosition(): UserPositionState {
  return {
    confidence: 'unavailable',
    source: 'none',
    updatedAt: Date.now(),
  };
}

export function confirmPositionAtNode(
  node: RouteNode,
  source: 'qr_checkpoint' | 'manual_selection'
): UserPositionState {
  return {
    confidence: 'confirmed',
    source,
    nodeId: node.id,
    buildingId: node.buildingId,
    floorId: node.floorId,
    coordinates: node.coordinates,
    updatedAt: Date.now(),
  };
}

export function applyOutdoorGpsReading(
  coords: LngLat,
  accuracyMeters: number
): { state: UserPositionState; isOnCampus: boolean } {
  const isOnCampus =
    coords.lat >= SJEC_CAMPUS_BOUNDS.minLat &&
    coords.lat <= SJEC_CAMPUS_BOUNDS.maxLat &&
    coords.lng >= SJEC_CAMPUS_BOUNDS.minLng &&
    coords.lng <= SJEC_CAMPUS_BOUNDS.maxLng;

  if (!isOnCampus || accuracyMeters > 60) {
    return {
      isOnCampus,
      state: {
        confidence: 'unavailable',
        source: 'gps',
        coordinates: coords,
        accuracyMeters,
        updatedAt: Date.now(),
      },
    };
  }

  return {
    isOnCampus: true,
    state: {
      confidence: 'estimated',
      source: 'gps',
      coordinates: coords,
      accuracyMeters,
      updatedAt: Date.now(),
    },
  };
}

export function parseQrCheckpointInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    const startNode = url.searchParams.get('startNode');
    if (startNode) return startNode;
  } catch {
    // Allow plain node ID or QR code string fallback
    if (/^(node-|QR-)[A-Za-z0-9-_]+$/.test(trimmed)) return trimmed;
  }
  return null;
}
