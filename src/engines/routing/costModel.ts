import type { RouteEdge, RouteNode } from '../../types/atlas';
import type { RoutePreference } from '../../types/navigation';
import { haversineMeters } from '../geo/haversine';

export { haversineMeters };

export const DEFAULT_WALK_SPEED_MPS = 1.2;

/** Vertical-connection time buffers used for the honest walk estimate. */
export const STAIRS_BUFFER_SECONDS = 20;
export const ELEVATOR_BUFFER_SECONDS = 45;
export const RAMP_BUFFER_SECONDS = 10;

/**
 * Cost of traversing an edge under a preference. Returns `null` when the edge
 * is forbidden for that preference (e.g. stairs under `avoid_stairs`).
 *
 * Costs are expressed in "equivalent meters" so the A* heuristic can stay
 * admissible: every additive penalty is a positive constant on top of the
 * surveyed walking distance.
 */
export function getEdgeCost(edge: RouteEdge, preference: RoutePreference): number | null {
  if (!edge.isAvailable) return null;

  if (preference === 'avoid_stairs' && edge.connectionType === 'stairs') return null;
  if (preference === 'avoid_lifts' && edge.connectionType === 'elevator') return null;

  let cost = Math.max(edge.distanceMeters, 1);

  if (edge.connectionType === 'stairs') cost += 12;
  if (edge.connectionType === 'elevator') cost += 18;
  if (edge.connectionType === 'ramp') cost += 4;

  if (
    preference === 'covered' && edge.connectionType === 'outdoor_path' &&
    (edge.covered !== true || edge.verification.status !== 'verified')
  ) {
    // Strong but finite preference: a covered detour is worth a moderate walk,
    // yet an absurd detour still loses to the direct uncovered path.
    cost *= 2.5;
  }

  return cost;
}

export function isEdgeExcludedByPreference(
  edge: RouteEdge,
  preference: RoutePreference
): boolean {
  if (!edge.isAvailable) return true;
  if (preference === 'avoid_stairs' && edge.connectionType === 'stairs') return true;
  if (preference === 'avoid_lifts' && edge.connectionType === 'elevator') return true;
  return false;
}

/**
 * Admissible A* heuristic. Only straight-line outdoor distance is used; indoor
 * SVG pixel distances are deliberately not converted (the scale varies per
 * floor plan), so we fall back to 0 — i.e. Dijkstra inside buildings.
 */
export function getHeuristicCost(from: RouteNode, to: RouteNode): number {
  if (
    from.environment === 'outdoor' &&
    to.environment === 'outdoor' &&
    from.coordinates &&
    to.coordinates
  ) {
    return haversineMeters(from.coordinates, to.coordinates);
  }
  return 0;
}

export interface RouteQuality {
  isVerifiedStepFree: boolean;
  isVerifiedCovered: boolean;
  hasUnverifiedSegments: boolean;
}

/**
 * Truthful route quality flags. `isVerifiedStepFree` is only true when every
 * single traversed edge was explicitly surveyed as `stepFree: true` — a route
 * through an unsurveyed corridor is never labelled step-free.
 */
export function computeRouteQuality(edges: RouteEdge[]): RouteQuality {
  if (edges.length === 0) {
    return {
      isVerifiedStepFree: false,
      isVerifiedCovered: false,
      hasUnverifiedSegments: false,
    };
  }

  const outdoorEdges = edges.filter((edge) => edge.connectionType === 'outdoor_path');

  return {
    isVerifiedStepFree: edges.every((edge) => edge.stepFree === true),
    isVerifiedCovered: outdoorEdges.every((edge) => edge.covered === true && edge.verification.status === 'verified'),
    hasUnverifiedSegments: edges.some((edge) => edge.verification.status !== 'verified'),
  };
}

export function estimateWalkSeconds(
  edges: RouteEdge[],
  walkSpeedMps: number = DEFAULT_WALK_SPEED_MPS
): number {
  const speed = walkSpeedMps > 0 ? walkSpeedMps : DEFAULT_WALK_SPEED_MPS;
  return edges.reduce((total, edge) => {
    let seconds = Math.max(edge.distanceMeters, 0) / speed;
    if (edge.connectionType === 'stairs') seconds += STAIRS_BUFFER_SECONDS;
    if (edge.connectionType === 'elevator') seconds += ELEVATOR_BUFFER_SECONDS;
    if (edge.connectionType === 'ramp') seconds += RAMP_BUFFER_SECONDS;
    return total + seconds;
  }, 0);
}

/**
 * Honest ETA: `null` when no surveyed distance exists, never a fabricated 0.
 */
export function estimateWalkMinutes(
  edges: RouteEdge[],
  walkSpeedMps: number = DEFAULT_WALK_SPEED_MPS
): number | null {
  if (edges.length === 0) return null;
  const totalDistance = edges.reduce((sum, edge) => sum + edge.distanceMeters, 0);
  if (totalDistance <= 0) return null;
  return Math.max(1, Math.ceil(estimateWalkSeconds(edges, walkSpeedMps) / 60));
}

/**
 * Human-readable warning when a preference had to fall back to the fastest
 * route because the strict constraint disconnected the graph.
 */
export function describePreferenceFallback(
  preference: RoutePreference,
  edges: RouteEdge[]
): string | null {
  if (preference === 'avoid_stairs' && edges.some((e) => e.connectionType === 'stairs')) {
    return 'No fully step-free route was found. Showing the fastest route, which includes stairs.';
  }
  if (preference === 'avoid_lifts' && edges.some((e) => e.connectionType === 'elevator')) {
    return 'No lift-free route was found. Showing the fastest route, which includes a lift.';
  }
  if (preference === 'covered' && edges.some((e) => e.connectionType === 'outdoor_path' && (e.covered !== true || e.verification.status !== 'verified'))) {
    return 'No fully covered route is surveyed yet. Showing the fastest available route with uncovered outdoor segments.';
  }
  return null;
}
