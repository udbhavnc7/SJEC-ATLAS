import type { PlaceLocale, RouteEdge, RouteNode } from '../../types/atlas';
import type { RouteManeuver, RouteManeuverKind } from '../../types/navigation';
import { roundDistanceForSpeech } from './localizer';

export type ManeuverTurn = NonNullable<RouteManeuver['turn']>;

export interface ManeuverGeneration {
  maneuvers: RouteManeuver[];
  gaps: string[];
}

const QUALITY_RANK: Record<NonNullable<RouteEdge['dimensionQuality']>, number> = {
  measured: 0,
  stepped: 1,
  plan_scaled: 2,
  unknown: 3,
};

export function classifyBearingTurn(incomingDeg: number, outgoingDeg: number): ManeuverTurn {
  const delta = ((outgoingDeg - incomingDeg + 540) % 360) - 180;
  const angle = Math.abs(delta);
  if (angle < 25) return 'straight';
  if (angle < 60) return delta > 0 ? 'slight_right' : 'slight_left';
  if (angle < 120) return delta > 0 ? 'right' : 'left';
  if (angle <= 160) return delta > 0 ? 'sharp_right' : 'sharp_left';
  return 'around';
}

function coordinateBearing(from: RouteNode, to: RouteNode): number | null {
  if (from.coordinates && to.coordinates) {
    const east = (to.coordinates.lng - from.coordinates.lng) * Math.cos((from.coordinates.lat * Math.PI) / 180);
    const north = to.coordinates.lat - from.coordinates.lat;
    if (Math.hypot(east, north) < 1e-10) return null;
    return (Math.atan2(east, north) * 180 / Math.PI + 360) % 360;
  }
  if (from.svgPoint && to.svgPoint) {
    const east = to.svgPoint.x - from.svgPoint.x;
    const north = from.svgPoint.y - to.svgPoint.y;
    if (Math.hypot(east, north) < 1e-6) return null;
    return (Math.atan2(east, north) * 180 / Math.PI + 360) % 360;
  }
  return null;
}

function traversedBearing(edge: RouteEdge, from: RouteNode, to: RouteNode): number | null {
  const forward = edge.fromNodeId === from.id && edge.toNodeId === to.id;
  const sourceBearing = isVerticalEdge(edge)
    ? edge.vertical?.exitBearingDeg
    : edge.bearingDeg ?? coordinateBearing(forward ? from : to, forward ? to : from);
  if (sourceBearing === undefined || sourceBearing === null || !Number.isFinite(sourceBearing)) return null;
  return (sourceBearing + (forward ? 0 : 180)) % 360;
}

function reverseTurn(turn: 'left' | 'right' | 'u_turn' | 'none' | undefined): 'left' | 'right' | 'u_turn' | null {
  if (turn === 'left') return 'right';
  if (turn === 'right') return 'left';
  if (turn === 'u_turn') return 'u_turn';
  return null;
}

function edgeQuality(edge: RouteEdge): NonNullable<RouteEdge['dimensionQuality']> {
  return edge.dimensionQuality ?? (Number.isFinite(edge.distanceMeters) && edge.distanceMeters >= 2 ? 'measured' : 'unknown');
}

function worseQuality(a: NonNullable<RouteEdge['dimensionQuality']>, b: NonNullable<RouteEdge['dimensionQuality']>) {
  return QUALITY_RANK[a] >= QUALITY_RANK[b] ? a : b;
}

function turnMessageKey(turn: ManeuverTurn): string {
  return `turn.${turn}`;
}

function isWalkingEdge(edge: RouteEdge): boolean {
  return edge.connectionType === 'corridor' || edge.connectionType === 'outdoor_path' || edge.connectionType === 'doorway';
}

function isVerticalEdge(edge: RouteEdge): boolean {
  return edge.connectionType === 'stairs' || edge.connectionType === 'elevator' || edge.connectionType === 'ramp';
}

function createManeuver(
  id: string,
  kind: RouteManeuverKind,
  fromNodeId: string,
  toNodeId: string,
  messageKey: string,
  params: Record<string, string | number> = {},
  extra: Partial<RouteManeuver> = {}
): RouteManeuver {
  return { id, kind, fromNodeId, toNodeId, messageKey, params, confidence: 'high', ...extra };
}

function appendArrivalViewHint(maneuvers: RouteManeuver[], node: RouteNode): boolean {
  if (!node.arrivalView) return false;
  const { opening, what } = node.arrivalView;
  const genericKey = `junction.opening_${opening}.generic`;
  const hintKey = what === 'corridor'
    ? (opening === 'ahead' ? 'junction.opening_ahead' : `junction.opening_${opening}`)
    : genericKey;
  const hintParams: Record<string, string | number> = what === 'corridor' && opening !== 'ahead' ? { what } : {};
  maneuvers.push(createManeuver(
    `hint:${node.id}`, 'junction_hint', node.id, node.id, hintKey, hintParams,
    { hint: { opening, what } }
  ));
  return true;
}

function directionForVertical(from: RouteNode, to: RouteNode): 'up' | 'down' | null {
  if (from.floorOrder === undefined || to.floorOrder === undefined || from.floorOrder === to.floorOrder) return null;
  return to.floorOrder > from.floorOrder ? 'up' : 'down';
}

function floorReference(direction: 'up' | 'down', language: 'en' | 'hi' | 'kn' | 'ml') {
  const forms = {
    en: { up: ['the next floor', 'the next floor'], down: ['the previous floor', 'the previous floor'] },
    hi: { up: ['अगली मंज़िल', 'अगली मंज़िल के लिए'], down: ['पिछली मंज़िल', 'पिछली मंज़िल तक'] },
    kn: { up: ['ಮುಂದಿನ ಮಹಡಿ', 'ಮುಂದಿನ ಮಹಡಿಗೆ'], down: ['ಹಿಂದಿನ ಮಹಡಿ', 'ಹಿಂದಿನ ಮಹಡಿಗೆ'] },
    ml: { up: ['അടുത്ത നില', 'അടുത്ത നിലയിലേക്ക്'], down: ['മുൻ നില', 'മുൻ നിലയിലേക്ക്'] },
  } as const;
  const [floor_ref, floor_ref_dat] = forms[language][direction];
  return { floor_ref, floor_ref_dat };
}

function verticalMessageKey(mode: 'stairs' | 'lift' | 'ramp', direction: 'up' | 'down' | null, turn: 'left' | 'right' | null): string {
  if (!direction) return `${mode}.unknown`;
  if (mode === 'stairs' && turn) return `turn.${turn}_stairs_${direction}`;
  return `${mode}.${direction}`;
}

function legacyKind(edge: RouteEdge): RouteManeuverKind {
  switch (edge.instructionKey) {
    case 'admin_enter_upper_staircase': return 'enter_building';
    case 'admin_steps_into_opening':
    case 'ab1_descend_to_fr_fred': return 'stairs';
    case 'admin_follow_corridor_to_sanjosh':
    case 'ab2_kalam_entrance_ahead':
    case 'ab1_follow_corridor_to_fr_fred': return 'arrive';
    default: return 'walk';
  }
}

function meaningfulNode(node: RouteNode | undefined): boolean {
  return Boolean(node?.arrivalView || node?.landmarks?.length);
}

function localizedPlaceSlots(node: RouteNode): Partial<Record<PlaceLocale, Record<string, string>>> | undefined {
  if (!node.placeLocalization) return undefined;
  const slots: Partial<Record<PlaceLocale, Record<string, string>>> = {};
  for (const language of ['hi', 'kn', 'ml', 'tcy', 'kok'] as const) {
    const name = node.placeLocalization.names?.[language]?.text;
    const inflections = node.placeLocalization.inflections?.[language];
    const values: Record<string, string> = {};
    if (name) values.place = name;
    if (inflections?.gen) values.place_gen = inflections.gen;
    if (inflections?.dat) values.place_dat = inflections.dat;
    if (inflections?.loc) values.place_loc = inflections.loc;
    if (Object.keys(values).length) slots[language] = values;
  }
  return Object.keys(slots).length ? slots : undefined;
}

function sameWalkingSegment(
  previous: RouteEdge,
  next: RouteEdge,
  via: RouteNode | undefined,
  previousBearing: number | null,
  nextBearing: number | null,
  firstTarget: RouteNode,
  nextTarget: RouteNode
): boolean {
  return isWalkingEdge(next)
    && !previous.instructionKey
    && !next.instructionKey
    && !previous.crossesRoad
    && !next.crossesRoad
    && !meaningfulNode(via)
    && previous.connectionType === next.connectionType
    && firstTarget.environment === nextTarget.environment
    && firstTarget.buildingId === nextTarget.buildingId
    && firstTarget.floorId === nextTarget.floorId
    && previousBearing !== null
    && nextBearing !== null
    && classifyBearingTurn(previousBearing, nextBearing) === 'straight';
}

function appendLandmarkChecks(
  maneuvers: RouteManeuver[],
  landmarks: NonNullable<RouteNode['landmarks']>,
  fromNodeId: string,
  toNodeId: string
): void {
  for (const landmark of landmarks) {
    if (!['left', 'right', 'ahead'].includes(landmark.side)) continue;
    maneuvers.push(createManeuver(
      `landmark:${landmark.id}`,
      'landmark_check',
      fromNodeId,
      toNodeId,
      `landmark.${landmark.side}`,
      { landmark: landmark.description || landmark.kind },
      { landmark }
    ));
  }
}

/** Builds deterministic, language-neutral actions. Missing bearings stay neutral and are surfaced in `gaps`. */
export function generateRouteManeuvers(
  nodeIds: string[],
  edges: RouteEdge[],
  nodeMap: Map<string, RouteNode>,
  language: 'en' | 'hi' | 'kn' | 'ml' = 'en'
): ManeuverGeneration {
  const maneuvers: RouteManeuver[] = [];
  const gaps: string[] = [];
  const firstNode = nodeMap.get(nodeIds[0]);
  let previousBearing = firstNode?.facingBearingDeg ?? null;
  let followingArrivalHint = false;
  let hasLegacyArrival = false;

  for (let edgeIndex = 0; edgeIndex < edges.length; edgeIndex += 1) {
    const edge = edges[edgeIndex];
    const fromNode = nodeMap.get(nodeIds[edgeIndex]);
    const toNode = nodeMap.get(nodeIds[edgeIndex + 1]);
    if (!fromNode || !toNode) {
      gaps.push(`Missing route node for edge ${edge.id}.`);
      continue;
    }

    const followsCuratedDirection = edge.fromNodeId === fromNode.id && edge.toNodeId === toNode.id;
    if (edge.instructionKey && followsCuratedDirection) {
      const kind = legacyKind(edge);
      maneuvers.push(createManeuver(
        `legacy:${edge.id}`, kind, fromNode.id, toNode.id, 'route.special',
        { instructionKey: edge.instructionKey },
        {
          connectionType: edge.connectionType,
          instructionKey: edge.instructionKey,
          exactDistanceMeters: edge.distanceMeters,
          distanceMeters: roundDistanceForSpeech(edge.distanceMeters, edgeQuality(edge)),
          dimensionQuality: edgeQuality(edge),
        }
      ));
      if (kind === 'arrive' && edgeIndex === edges.length - 1) hasLegacyArrival = true;
      previousBearing = traversedBearing(edge, fromNode, toNode);
      followingArrivalHint = false;
      continue;
    }

    if (isVerticalEdge(edge)) {
      const forward = edge.fromNodeId === fromNode.id && edge.toNodeId === toNode.id;
      const explicitTurn = edge.vertical?.landingTurn && edge.vertical.landingTurn !== 'none'
        ? (forward ? edge.vertical.landingTurn : reverseTurn(edge.vertical.landingTurn))
        : null;
      const turn = explicitTurn === 'u_turn' ? 'around' : explicitTurn;
      const direction = directionForVertical(fromNode, toNode);
      const exitOrientation = traversedBearing(edge, fromNode, toNode);
      const mode: 'stairs' | 'lift' | 'ramp' = edge.connectionType === 'stairs'
        ? 'stairs' : edge.connectionType === 'elevator' ? 'lift' : 'ramp';
      const floors = edge.vertical?.floors ?? (Math.abs((toNode.floorOrder ?? 0) - (fromNode.floorOrder ?? 0)) || 1);
      const floorLabel = edge.vertical?.toFloorLabel ?? toNode.floorLabel;
      const canNameTargetFloor = floors === 1 || Boolean(floorLabel);
      const spokenDirection = direction && canNameTargetFloor ? direction : null;
      const floorForms: Record<string, string> = direction && floors === 1
        ? floorReference(direction, language)
        : direction && floors > 1 && floorLabel ? { floor_ref: floorLabel } : {};
      const combinedTurn: 'left' | 'right' | null = mode === 'stairs' && spokenDirection && (turn === 'left' || turn === 'right')
        ? turn : null;
      const messageKey = verticalMessageKey(mode, spokenDirection, combinedTurn);

      if (turn) {
        const decisionLandmarks = [
          ...(fromNode.landmarks ?? []),
          ...(edges[edgeIndex - 1]?.landmarks ?? []),
        ].filter((landmark, index, all) => all.findIndex((candidate) => candidate.id === landmark.id) === index);
        appendLandmarkChecks(maneuvers, decisionLandmarks, fromNode.id, toNode.id);
      }
      if (turn && !combinedTurn) {
        maneuvers.push(createManeuver(
          `turn:${edge.id}`, 'turn', fromNode.id, toNode.id, turnMessageKey(turn), {}, { turn }
        ));
      }
      if (!direction && fromNode.floorId !== toNode.floorId) {
        gaps.push(`Floor direction is unknown at connector ${edge.id}.`);
      }
      if (direction && !canNameTargetFloor) {
        gaps.push(`Destination floor label is missing for connector ${edge.id}.`);
      }
      if (exitOrientation === null && toNode.environment === 'indoor') {
        gaps.push(`Exit orientation is not recorded for connector ${edge.id}.`);
      }
      const confidence = exitOrientation !== null ? 'high' : 'low';
      const params: Record<string, string | number> = { ...floorForms };
      maneuvers.push(createManeuver(
        `vertical:${edge.id}`,
        mode,
        fromNode.id,
        toNode.id,
        messageKey,
        params,
        {
          connectionType: edge.connectionType,
          confidence,
          ...(turn ? { turn } : {}),
          vertical: { mode, direction: direction ?? 'unknown', floors, ...(floorLabel ? { toFloorLabel: floorLabel } : {}) },
        }
      ));

      followingArrivalHint = appendArrivalViewHint(maneuvers, toNode);

      previousBearing = exitOrientation;
      continue;
    }

    const environmentChange = fromNode.environment !== toNode.environment;
    if (environmentChange && (edge.connectionType === 'doorway' || fromNode.environment !== toNode.environment)) {
      const entering = fromNode.environment === 'outdoor' && toNode.environment === 'indoor';
      const buildingName = entering ? toNode.buildingName : fromNode.buildingName;
      const place = buildingName ?? (entering ? toNode.label : fromNode.label);
      maneuvers.push(createManeuver(
        `building:${edge.id}`,
        entering ? 'enter_building' : 'exit_building',
        fromNode.id,
        toNode.id,
        entering ? 'building.enter' : 'building.exit',
        { place },
        { connectionType: edge.connectionType }
      ));
      previousBearing = traversedBearing(edge, fromNode, toNode);
      followingArrivalHint = false;
      continue;
    }

    if (!isWalkingEdge(edge)) continue;
    const segmentStartIndex = edgeIndex;
    if (edge.crossesRoad) {
      maneuvers.push(createManeuver(`cross:${edge.id}`, 'cross_road', fromNode.id, toNode.id, 'cross.road'));
    }

    let segmentDistance = Number.isFinite(edge.distanceMeters) ? Math.max(0, edge.distanceMeters) : 0;
    let segmentQuality = edgeQuality(edge);
    let segmentEndNode = toNode;
    let finalBearing = traversedBearing(edge, fromNode, toNode);
    while (edgeIndex + 1 < edges.length) {
      const nextEdge = edges[edgeIndex + 1];
      const viaNode = segmentEndNode;
      const nextTarget = nodeMap.get(nodeIds[edgeIndex + 2]);
      if (!nextTarget) break;
      const nextBearing = traversedBearing(nextEdge, viaNode, nextTarget);
      if (!sameWalkingSegment(edge, nextEdge, viaNode, finalBearing, nextBearing, toNode, nextTarget)) break;
      segmentDistance += Number.isFinite(nextEdge.distanceMeters) ? Math.max(0, nextEdge.distanceMeters) : 0;
      segmentQuality = worseQuality(segmentQuality, edgeQuality(nextEdge));
      segmentEndNode = nextTarget;
      finalBearing = nextBearing;
      edgeIndex += 1;
    }

    const decisionLandmarks = [
      ...(fromNode.landmarks ?? []),
      ...(edges[segmentStartIndex - 1]?.landmarks ?? []),
    ].filter((landmark, index, all) => all.findIndex((candidate) => candidate.id === landmark.id) === index);
    if (decisionLandmarks.length && previousBearing !== null && finalBearing !== null
      && classifyBearingTurn(previousBearing, finalBearing) !== 'straight') {
      appendLandmarkChecks(maneuvers, decisionLandmarks, fromNode.id, toNode.id);
    }

    const turn = previousBearing !== null && finalBearing !== null
      ? classifyBearingTurn(previousBearing, finalBearing)
      : null;
    const spokenDistance = roundDistanceForSpeech(segmentDistance, segmentQuality);
    if (turn && turn !== 'straight' && (spokenDistance === null || (turn !== 'left' && turn !== 'right'))) {
      maneuvers.push(createManeuver(
        `turn:${edge.id}`, 'turn', fromNode.id, toNode.id, turnMessageKey(turn), {}, { turn }
      ));
    }

    let messageKey: string;
    const params: Record<string, string | number> = {};
    const firstMovement = !maneuvers.some((item) => ['walk', 'stairs', 'lift', 'ramp'].includes(item.kind));
    if (!followingArrivalHint && firstMovement && previousBearing === null && turn === null) {
      messageKey = 'walk.toward';
      params.place = toNode.label;
    } else if (spokenDistance !== null) {
      params.distance = spokenDistance;
      if (segmentQuality === 'plan_scaled') messageKey = 'walk.about';
      else if (turn === 'left' || turn === 'right') messageKey = `walk.${turn}_then`;
      else if (turn === 'straight') messageKey = followingArrivalHint ? 'walk.along' : 'walk.straight';
      else messageKey = 'walk.along.path';
    } else {
      messageKey = followingArrivalHint ? 'walk.along.unknown' : 'walk.straight.unknown';
    }
    const confidence = segmentQuality === 'unknown' ? 'low' : segmentQuality === 'plan_scaled' ? 'medium' : 'high';
    maneuvers.push(createManeuver(
      `walk:${edge.id}`,
      'walk',
      fromNode.id,
      segmentEndNode.id,
      messageKey,
      params,
      {
        connectionType: edge.connectionType,
        distanceMeters: spokenDistance,
        exactDistanceMeters: segmentDistance,
        dimensionQuality: segmentQuality,
        ...(turn ? { turn } : {}),
        confidence,
      }
    ));
    previousBearing = finalBearing;
    followingArrivalHint = appendArrivalViewHint(maneuvers, segmentEndNode);
  }

  const destination = nodeMap.get(nodeIds.at(-1) ?? '');
  if (destination && !hasLegacyArrival && (edges.length > 0 || destination.type === 'destination')) {
    const place = destination.placeName ?? destination.label;
    maneuvers.push(createManeuver(
      `arrive:${destination.id}`, 'arrive', destination.id, destination.id, 'arrive.entrance',
      { place },
      {
        place: { name: place, ...(destination.placeSide ? { side: destination.placeSide } : {}) },
        ...(localizedPlaceSlots(destination) ? { localizedSlots: localizedPlaceSlots(destination) } : {}),
      }
    ));
  }

  return { maneuvers: maneuvers.map((item, index) => ({ ...item, id: `${index + 1}:${item.id}` })), gaps };
}
