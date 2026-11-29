import type { RouteEdge, RouteNode } from '../../types/atlas';
import type { RouteStep } from '../../types/navigation';

export type TurnDirection = 'left' | 'right' | 'straight' | 'u_turn';

const STRAIGHT_MAX_DEGREES = 25;
const U_TURN_MIN_DEGREES = 150;

interface Vec2 {
  x: number;
  y: number;
}

/**
 * Converts a node into a local planar vector. Outdoor coordinates are
 * projected to meters (east/north); SVG points are converted to a north-up
 * plane by flipping the Y axis so turn maths is identical indoors/outdoors.
 */
function toPlanarVector(node: RouteNode): Vec2 | null {
  if (node.environment === 'outdoor' && node.coordinates) {
    const metersPerDegreeLat = 111_320;
    const metersPerDegreeLng =
      metersPerDegreeLat * Math.cos((node.coordinates.lat * Math.PI) / 180);
    return {
      x: node.coordinates.lng * metersPerDegreeLng,
      y: node.coordinates.lat * metersPerDegreeLat,
    };
  }
  if (node.svgPoint) {
    return { x: node.svgPoint.x, y: -node.svgPoint.y };
  }
  return null;
}

function subtract(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

/**
 * Turn direction at `via` when walking `from -> via -> to`.
 * Returns `null` when geometry is unavailable (never guesses).
 */
export function computeTurnDirection(
  from: RouteNode,
  via: RouteNode,
  to: RouteNode
): TurnDirection | null {
  const fromVec = toPlanarVector(from);
  const viaVec = toPlanarVector(via);
  const toVec = toPlanarVector(to);
  if (!fromVec || !viaVec || !toVec) return null;

  const incoming = subtract(viaVec, fromVec);
  const outgoing = subtract(toVec, viaVec);
  const incomingLength = Math.hypot(incoming.x, incoming.y);
  const outgoingLength = Math.hypot(outgoing.x, outgoing.y);
  if (incomingLength < 1e-6 || outgoingLength < 1e-6) return null;

  const cross = incoming.x * outgoing.y - incoming.y * outgoing.x;
  const dot = incoming.x * outgoing.x + incoming.y * outgoing.y;
  const angleDegrees = (Math.atan2(Math.abs(cross), dot) * 180) / Math.PI;

  if (angleDegrees >= U_TURN_MIN_DEGREES) return 'u_turn';
  if (angleDegrees <= STRAIGHT_MAX_DEGREES) return 'straight';
  return cross > 0 ? 'left' : 'right';
}

function turnPhrase(direction: TurnDirection): string {
  switch (direction) {
    case 'left':
      return 'Turn left';
    case 'right':
      return 'Turn right';
    case 'u_turn':
      return 'Turn around';
    case 'straight':
    default:
      return 'Continue straight';
  }
}

function buildMovementInstruction(
  previousNode: RouteNode | null,
  fromNode: RouteNode,
  toNode: RouteNode,
  isLastStep: boolean
): string {
  if (isLastStep) {
    return `Arrive at ${toNode.label}`;
  }

  if (!previousNode) {
    return `Head toward ${toNode.label}`;
  }

  const direction = computeTurnDirection(previousNode, fromNode, toNode);
  if (!direction) {
    return `Continue toward ${toNode.label}`;
  }
  return `${turnPhrase(direction)} toward ${toNode.label}`;
}

/**
 * Builds clear, human-friendly turn-by-turn instructions from a solved path.
 * Every instruction names a verified node label so it can be matched against
 * campus signage; no distances or times are invented here.
 */
export function buildRouteSteps(
  nodeIds: string[],
  edges: RouteEdge[],
  nodeMap: Map<string, RouteNode>
): RouteStep[] {
  const steps: RouteStep[] = [];

  for (let i = 0; i < edges.length; i++) {
    const fromNode = nodeMap.get(nodeIds[i]);
    const toNode = nodeMap.get(nodeIds[i + 1]);
    if (!fromNode || !toNode) continue;

    const edge = edges[i];
    const isLastStep = i === edges.length - 1;
    let transitionType: RouteStep['transitionType'];
    let instruction: string;

    if (edge.instructionKey === 'admin_enter_upper_staircase') {
      transitionType = 'enter_building';
      instruction = 'Enter the Administrative Block and walk toward the upper staircase.';
    } else if (edge.instructionKey === 'admin_steps_into_opening') {
      transitionType = 'floor_change';
      instruction = 'Take the upper staircase. At the top, go through the opening in front of the steps into the corridor.';
    } else if (edge.instructionKey === 'admin_follow_corridor_to_sanjosh') {
      instruction = 'Follow the opening corridor to the Sanjosh Hall entrance.';
    } else if (edge.instructionKey === 'ab2_kalam_entrance_ahead') {
      instruction = 'At the fifth-floor lift lobby, the Kalam Auditorium entrance is straight ahead.';
    } else if (edge.instructionKey === 'ab1_descend_to_fr_fred') {
      transitionType = 'floor_change';
      instruction = 'Enter Academic Block I, take the stairs down to the basement, and reach the basement landing.';
    } else if (edge.instructionKey === 'ab1_follow_corridor_to_fr_fred') {
      instruction = 'Follow the basement corridor to the Fr Fred Memorial Hall entrance.';
    } else if (fromNode.environment === 'outdoor' && toNode.environment === 'indoor') {
      transitionType = 'enter_building';
      instruction = `Enter the building at ${fromNode.label}, then continue to ${toNode.label}`;
    } else if (fromNode.environment === 'indoor' && toNode.environment === 'outdoor') {
      transitionType = 'exit_building';
      instruction = `Exit the building via ${fromNode.label}, then head toward ${toNode.label}`;
    } else if (edge.connectionType === 'stairs') {
      transitionType = 'floor_change';
      instruction = `Take the stairs from ${fromNode.label} to ${toNode.label}`;
    } else if (edge.connectionType === 'elevator') {
      transitionType = 'floor_change';
      instruction = `Take the lift from ${fromNode.label} to ${toNode.label}`;
    } else if (edge.connectionType === 'ramp') {
      instruction = `Follow the ramp from ${fromNode.label} to ${toNode.label}`;
    } else if (isLastStep) {
      transitionType = 'arrive';
      instruction = `Arrive at ${toNode.label}`;
    } else {
      instruction = buildMovementInstruction(
        i > 0 ? nodeMap.get(nodeIds[i - 1]) ?? null : null,
        fromNode,
        toNode,
        isLastStep
      );
    }

    steps.push({
      index: steps.length + 1,
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      instruction,
      instructionKey: edge.instructionKey,
      connectionType: edge.connectionType,
      distanceMeters: edge.distanceMeters,
      environment: toNode.environment,
      buildingId: toNode.buildingId,
      floorId: toNode.floorId,
      transitionType,
      landmarkPhotoUrl: toNode.landmarkPhotoUrl,
    });
  }

  return steps;
}

/**
 * Groups consecutive steps by building + floor so the UI can offer an
 * `Outdoor -> AB-III Ground -> AB-III Floor 5` segment switcher.
 */
export interface RouteSegment {
  environment: 'outdoor' | 'indoor';
  buildingId?: string;
  floorId?: string;
  stepIndices: number[];
  distanceMeters: number;
}

export function groupRouteSegments(steps: RouteStep[]): RouteSegment[] {
  const segments: RouteSegment[] = [];

  for (const step of steps) {
    const last = segments.at(-1);
    const sameSegment =
      last &&
      last.environment === step.environment &&
      last.buildingId === step.buildingId &&
      last.floorId === step.floorId;

    if (sameSegment) {
      last.stepIndices.push(step.index);
      last.distanceMeters += step.distanceMeters;
      continue;
    }

    segments.push({
      environment: step.environment,
      buildingId: step.buildingId,
      floorId: step.floorId,
      stepIndices: [step.index],
      distanceMeters: step.distanceMeters,
    });
  }

  return segments;
}
