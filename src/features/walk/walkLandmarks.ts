import { haversineMeters } from '@/engines/geo/haversine';
import type { CampusPlace, RouteNode } from '@/types/atlas';
import type { ComputedRoute, RouteStep } from '@/types/navigation';
import { isDecisionStep, type WalkConfidence } from './walkSession';

export interface ArrivalSummary {
  destinationLabel: string;
  destinationNodeId: string;
  place?: CampusPlace;
  entranceSide?: 'left' | 'right' | 'ahead';
}

export const WALK_CONFIDENCE_META: Record<
  WalkConfidence,
  { label: string; variant: 'confirmed' | 'estimated' | 'unavailable' }
> = {
  confirmed: { label: 'Location confirmed', variant: 'confirmed' },
  estimated: { label: 'Estimated location', variant: 'estimated' },
  unavailable: { label: 'Location unavailable', variant: 'unavailable' },
};

/**
 * Selects up to `limit` nearby canonical nodes for "I'm lost" recovery,
 * favouring the same floor/building and QR checkpoints when indoor, or
 * Haversine distance when outdoor coordinates exist.
 */
export function findNearestRecoveryNodes(
  nodes: readonly RouteNode[],
  referenceNodeId: string | undefined,
  limit = 3
): RouteNode[] {
  if (nodes.length === 0 || limit <= 0) return [];
  const reference = referenceNodeId ? nodes.find((node) => node.id === referenceNodeId) : undefined;
  if (!reference) {
    return [...nodes]
      .sort((a, b) => Number(Boolean(b.qrCheckpointCode)) - Number(Boolean(a.qrCheckpointCode)) || a.label.localeCompare(b.label))
      .slice(0, limit);
  }

  const ranked = nodes
    .filter((node) => node.id !== reference.id)
    .map((node) => {
      let score = 10_000;
      if (reference.floorId && node.floorId === reference.floorId) {
        if (reference.svgPoint && node.svgPoint) {
          score = Math.hypot(node.svgPoint.x - reference.svgPoint.x, node.svgPoint.y - reference.svgPoint.y) / 10;
        } else {
          score = 20;
        }
      } else if (reference.buildingId && node.buildingId === reference.buildingId) {
        score = 80;
      } else if (reference.coordinates && node.coordinates) {
        score = 100 + haversineMeters(reference.coordinates, node.coordinates);
      } else if (node.qrCheckpointCode) {
        score = 500;
      }
      if (node.qrCheckpointCode) score = Math.max(0, score - 5);
      return { node, score };
    })
    .sort((a, b) => a.score - b.score || a.node.label.localeCompare(b.node.label));

  return ranked.slice(0, limit).map((item) => item.node);
}

/**
 * Returns a human-readable landmark or decision target for confirmation prompts,
 * without inventing landmarks that do not exist in the step or node graph.
 */
export function stepLandmarkPrompt(
  step: RouteStep | undefined,
  nodes: readonly RouteNode[]
): string | null {
  if (!step || !isDecisionStep(step)) return null;
  if (step.maneuver?.landmark?.description) return step.maneuver.landmark.description;
  const target = nodes.find((node) => node.id === step.toNodeId);
  return target?.label ?? null;
}

export function arrivalSummary(
  route: ComputedRoute,
  nodes: readonly RouteNode[],
  places: readonly CampusPlace[]
): ArrivalSummary {
  const destinationNode = nodes.find((node) => node.id === route.destinationNodeId);
  const place = places.find((candidate) => candidate.routeNodeId === route.destinationNodeId);
  const lastStep = route.steps[route.steps.length - 1];
  return {
    destinationLabel: place?.name ?? destinationNode?.label ?? route.destinationNodeId,
    destinationNodeId: route.destinationNodeId,
    place,
    entranceSide: lastStep?.maneuver?.place?.side,
  };
}

export function stepTimeoutMs(step: RouteStep | undefined): number {
  const distance = step && Number.isFinite(step.distanceMeters) ? Math.max(0, step.distanceMeters) : 12;
  const estimatedWalkMs = Math.round((distance / 1.1) * 1000);
  return Math.max(18_000, Math.min(60_000, estimatedWalkMs + 8_000));
}
