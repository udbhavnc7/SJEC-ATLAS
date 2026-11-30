import type { RouteEdge, RouteNode } from '../../types/atlas';
import type { RouteStep } from '../../types/navigation';
import { generateRouteManeuvers, type ManeuverGeneration } from './maneuvers';
import { localizeManeuver } from './localizer';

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

/** Builds localized sentence steps from the structured maneuvers for a solved path. */
export function buildRouteSteps(
  nodeIds: string[],
  edges: RouteEdge[],
  nodeMap: Map<string, RouteNode>,
  generation?: ManeuverGeneration
): RouteStep[] {
  const { maneuvers } = generation ?? generateRouteManeuvers(nodeIds, edges, nodeMap);
  return maneuvers.flatMap((maneuver, index) => {
    const fromNode = nodeMap.get(maneuver.fromNodeId);
    const toNode = nodeMap.get(maneuver.toNodeId);
    if (!fromNode || !toNode) return [];
    const instruction = maneuver.instructionKey
      ? legacyInstruction(maneuver.instructionKey)
      : maneuver.kind === 'arrive' ? `Arrive at ${toNode.label}`
      : localizeManeuver(maneuver, 'en') ?? `Continue toward ${toNode.label}`;
    const transitionType: RouteStep['transitionType'] = maneuver.kind === 'enter_building'
      ? 'enter_building'
      : maneuver.kind === 'exit_building'
        ? 'exit_building'
        : ['stairs', 'lift', 'ramp'].includes(maneuver.kind)
          ? 'floor_change'
          : maneuver.kind === 'arrive' ? 'arrive' : undefined;
    const connectionType = maneuver.connectionType
      ?? (maneuver.kind === 'stairs' ? 'stairs' : maneuver.kind === 'lift' ? 'elevator' : maneuver.kind === 'ramp' ? 'ramp' : 'corridor');
    return [{
      index: index + 1,
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      instruction,
      instructionKey: maneuver.instructionKey,
      connectionType,
      distanceMeters: maneuver.exactDistanceMeters ?? 0,
      environment: toNode.environment,
      buildingId: toNode.buildingId,
      floorId: toNode.floorId,
      transitionType,
      landmarkPhotoUrl: toNode.landmarkPhotoUrl,
      maneuver,
    }];
  });
}

function legacyInstruction(key: NonNullable<RouteEdge['instructionKey']>): string {
  const instructions: Record<NonNullable<RouteEdge['instructionKey']>, string> = {
    admin_enter_upper_staircase: 'Enter the Administrative Block and walk toward the upper staircase.',
    admin_steps_into_opening: 'Take the upper staircase. At the top, go through the opening in front of the steps into the corridor.',
    admin_follow_corridor_to_sanjosh: 'Follow the opening corridor to the Sanjosh Hall entrance.',
    ab2_kalam_entrance_ahead: 'At the fifth-floor lift lobby, the Kalam Auditorium entrance is straight ahead.',
    ab1_descend_to_fr_fred: 'Enter Academic Block I, take the stairs down to the basement, and reach the basement landing.',
    ab1_follow_corridor_to_fr_fred: 'Follow the basement corridor to the Fr Fred Memorial Hall entrance.',
  };
  return instructions[key];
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
