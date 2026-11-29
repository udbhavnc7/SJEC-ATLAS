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
  source: 'qr_checkpoint' | 'manual_selection',
  now: number = Date.now()
): UserPositionState {
  return {
    confidence: 'confirmed',
    source,
    nodeId: node.id,
    buildingId: node.buildingId,
    floorId: node.floorId,
    coordinates: node.coordinates,
    updatedAt: now,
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

/**
 * Resolves a scanned QR payload / `?startNode=` deep link to a canonical route
 * node and a `confirmed` position state. Returns `null` for unknown codes so
 * the UI can show an honest "checkpoint not recognised" message.
 */
export function resolveQrCheckpointInput(
  raw: string,
  nodes: RouteNode[],
  now: number = Date.now()
): { state: UserPositionState; node: RouteNode } | null {
  const parsed = parseQrCheckpointInput(raw);
  if (!parsed) return null;

  const node = nodes.find(
    (candidate) => candidate.id === parsed || candidate.qrCheckpointCode === parsed
  );
  if (!node) return null;

  return {
    state: confirmPositionAtNode(node, 'qr_checkpoint', now),
    node,
  };
}

export const CONFIRMED_POSITION_TTL_MS = 5 * 60 * 1000;
export const ESTIMATED_POSITION_TTL_MS = 15 * 60 * 1000;

export interface ConfidenceDecayOptions {
  confirmedTtlMs?: number;
  estimatedTtlMs?: number;
}

/**
 * Time-based honesty decay:
 * - `confirmed` → `estimated` after the confirmed TTL (the exact node anchor is
 *   dropped, because the user may have walked away).
 * - `estimated` → `unavailable` after the estimated TTL.
 *
 * This is intentionally independent of React so it can be unit-tested and
 * driven by a single interval in the UI.
 */
export function degradePositionConfidence(
  state: UserPositionState,
  now: number = Date.now(),
  options: ConfidenceDecayOptions = {}
): UserPositionState {
  const confirmedTtlMs = options.confirmedTtlMs ?? CONFIRMED_POSITION_TTL_MS;
  const estimatedTtlMs = options.estimatedTtlMs ?? ESTIMATED_POSITION_TTL_MS;
  const elapsed = now - state.updatedAt;

  if (state.confidence === 'confirmed' && elapsed >= confirmedTtlMs) {
    return {
      ...state,
      confidence: 'estimated',
      nodeId: undefined,
      unconfirmedDistanceMeters: state.unconfirmedDistanceMeters ?? 0,
      updatedAt: now,
    };
  }

  if (state.confidence === 'estimated' && elapsed >= estimatedTtlMs) {
    return {
      ...state,
      confidence: 'unavailable',
      nodeId: undefined,
      updatedAt: now,
    };
  }

  return state;
}

/**
 * Re-anchors after a wrong turn. The caller supplies the verified landmark /
 * floor node the user tapped or scanned; confidence becomes `confirmed` and
 * accumulated drift is cleared.
 */
export function recoverPositionAtNode(
  node: RouteNode,
  source: 'qr_checkpoint' | 'manual_selection',
  now: number = Date.now()
): UserPositionState {
  return {
    ...confirmPositionAtNode(node, source, now),
    unconfirmedDistanceMeters: 0,
  };
}
