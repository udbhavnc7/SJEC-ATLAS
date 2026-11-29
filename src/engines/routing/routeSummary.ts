import type { ComputedRoute } from '../../types/navigation';
import type { RouteNode } from '../../types/atlas';

export interface RouteAccessibilitySummary {
  totalDistanceMeters: number;
  outdoorDistanceMeters: number;
  indoorDistanceMeters: number;
  coveredDistanceMeters: number;
  stepFreeDistanceMeters: number;
  stairCount: number;
  liftCount: number;
  rampCount: number;
  doorwayCount: number;
  buildingEnterCount: number;
  buildingExitCount: number;
  floorChangeCount: number;
  /** True when at least one edge has no surveyed `covered` value. */
  hasUnsurveyedCovered: boolean;
  /** True when at least one indoor edge has no surveyed `stepFree` value. */
  hasUnsurveyedStepFree: boolean;
  /** Honest badge label derived only from surveyed data. */
  label: 'step-free' | 'covered' | 'mixed' | 'unsurveyed';
}

/**
 * Summarises a computed route for the accessibility / covered / verified
 * badges. Every figure is derived from surveyed edge flags; an `undefined`
 * flag contributes to the `unsurveyed` totals rather than being counted as
 * either available or unavailable.
 */
export function summarizeRouteAccessibility(
  route: ComputedRoute,
  nodes: RouteNode[]
): RouteAccessibilitySummary {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const edges = route.edges;

  let outdoorDistanceMeters = 0;
  let indoorDistanceMeters = 0;
  let coveredDistanceMeters = 0;
  let stepFreeDistanceMeters = 0;
  let stairCount = 0;
  let liftCount = 0;
  let rampCount = 0;
  let doorwayCount = 0;
  let buildingEnterCount = 0;
  let buildingExitCount = 0;
  let floorChangeCount = 0;
  let hasUnsurveyedCovered = false;
  let hasUnsurveyedStepFree = false;

  for (let index = 0; index < edges.length; index += 1) {
    const edge = edges[index];
    const fromNode = nodeMap.get(edge.fromNodeId);
    const toNode = nodeMap.get(edge.toNodeId);
    if (!fromNode || !toNode) continue;

    const distance = Math.max(0, edge.distanceMeters);
    if (fromNode.environment === 'outdoor' && toNode.environment === 'outdoor') {
      outdoorDistanceMeters += distance;
    } else if (fromNode.environment === 'indoor' || toNode.environment === 'indoor') {
      indoorDistanceMeters += distance;
    }

    if (fromNode.environment === 'outdoor' && toNode.environment === 'indoor') {
      buildingEnterCount += 1;
    } else if (fromNode.environment === 'indoor' && toNode.environment === 'outdoor') {
      buildingExitCount += 1;
    }

    if (fromNode.floorId && toNode.floorId && fromNode.floorId !== toNode.floorId) {
      floorChangeCount += 1;
    }

    switch (edge.connectionType) {
      case 'stairs':
        stairCount += 1;
        break;
      case 'elevator':
        liftCount += 1;
        break;
      case 'ramp':
        rampCount += 1;
        break;
      case 'doorway':
        doorwayCount += 1;
        break;
      default:
        break;
    }

    if (edge.covered === true) {
      coveredDistanceMeters += distance;
    } else if (edge.covered === undefined) {
      hasUnsurveyedCovered = true;
    }

    if (edge.stepFree === true) {
      stepFreeDistanceMeters += distance;
    } else if (edge.stepFree === undefined && toNode.environment === 'indoor') {
      hasUnsurveyedStepFree = true;
    }
  }

  const totalDistanceMeters = route.totalDistanceMeters;
  const indoorEdges = edges.filter((edge) => {
    const from = nodeMap.get(edge.fromNodeId);
    const to = nodeMap.get(edge.toNodeId);
    return from?.environment === 'indoor' || to?.environment === 'indoor';
  });

  const allIndoorStepFree =
    indoorEdges.length === 0 || (indoorEdges.every((edge) => edge.stepFree === true) && !hasUnsurveyedStepFree);
  const allCovered =
    edges.length > 0 &&
    edges.every((edge) => edge.covered === true) &&
    !hasUnsurveyedCovered;

  let label: RouteAccessibilitySummary['label'];
  if (edges.length === 0) {
    label = 'unsurveyed';
  } else if (hasUnsurveyedStepFree || hasUnsurveyedCovered) {
    label = 'unsurveyed';
  } else if (allIndoorStepFree && allCovered) {
    label = 'step-free';
  } else if (allCovered) {
    label = 'covered';
  } else {
    label = 'mixed';
  }

  return {
    totalDistanceMeters,
    outdoorDistanceMeters,
    indoorDistanceMeters,
    coveredDistanceMeters,
    stepFreeDistanceMeters,
    stairCount,
    liftCount,
    rampCount,
    doorwayCount,
    buildingEnterCount,
    buildingExitCount,
    floorChangeCount,
    hasUnsurveyedCovered,
    hasUnsurveyedStepFree,
    label,
  };
}

/**
 * Returns a short, user-facing route description for screen readers and badges.
 */
export function describeRouteAccessibility(summary: RouteAccessibilitySummary): string {
  if (summary.label === 'unsurveyed') {
    return 'Survey-pending route: step-free and covered details are not yet verified.';
  }

  const parts: string[] = [];
  if (summary.stairCount > 0) parts.push(`${summary.stairCount} stair section(s)`);
  if (summary.liftCount > 0) parts.push(`${summary.liftCount} lift(s)`);
  if (summary.rampCount > 0) parts.push(`${summary.rampCount} ramp(s)`);
  if (summary.coveredDistanceMeters > 0) {
    parts.push(`${Math.round(summary.coveredDistanceMeters)} m under cover`);
  }

  const prefix = summary.label === 'step-free' ? 'Step-free route' : 'Covered route';
  return parts.length > 0 ? `${prefix}: ${parts.join(', ')}.` : `${prefix}.`;
}
