import type { RouteEdge, RouteNode } from '../../types/atlas';
import type { BuildingLayout, LayoutNode } from './types';

export interface LayoutGraphAdapterOptions {
  generatedAt?: string;
  existingOutdoorNodes?: RouteNode[];
}

export interface AdaptedLayoutGraph {
  nodes: RouteNode[];
  edges: RouteEdge[];
  omittedUnknownLengthEdges: string[];
  unresolvedOutdoorReferences: string[];
  verticalTravelDistanceIncluded: false;
}

function routeNodeType(node: LayoutNode, entranceNodeIds: Set<string>): RouteNode['type'] {
  if (node.kind === 'outdoor_link') return 'outdoor_junction';
  if (node.kind === 'entrance' || entranceNodeIds.has(node.id)) return 'building_entrance';
  if (node.kind === 'room_door') return 'destination';
  if (node.kind === 'stair_landing') return 'stairs_landing';
  if (node.kind === 'lift_lobby') return 'elevator_landing';
  if (node.kind === 'door') return 'room_door';
  return 'indoor_junction';
}

function verificationFor(layout: BuildingLayout, generatedAt: string) {
  const status = layout.building.survey.review_status;
  const verified = status === 'verified';
  return {
    status: verified ? ('verified' as const) : status === 'surveyed' ? ('needs_review' as const) : ('unverified' as const),
    origin: layout.fictional ? ('sample_placeholder' as const) : ('campus_survey' as const),
    source: layout.source?.file ?? `layout:${layout.building.id}`,
    ...(verified && layout.building.survey.verified_by ? { verifiedBy: layout.building.survey.verified_by } : {}),
    ...(verified && layout.building.survey.verified_on ? { verifiedAt: layout.building.survey.verified_on } : {}),
    updatedAt: generatedAt,
    ...(layout.fictional ? { notes: 'Fictional test fixture. Never use as campus navigation data.' } : {}),
  };
}

function connectionTypeForTags(tags: string[], outdoors: boolean): RouteEdge['connectionType'] {
  if (outdoors) return 'outdoor_path';
  if (tags.includes('doorway')) return 'doorway';
  return 'corridor';
}

/** Converts layout additions without mutating the current canonical campus graph. */
export function adaptLayoutToRouteGraph(
  layout: BuildingLayout,
  options: LayoutGraphAdapterOptions = {}
): AdaptedLayoutGraph {
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const verification = verificationFor(layout, generatedAt);
  const entranceNodeIds = new Set(layout.entrances.map((entrance) => entrance.node_id));
  const floorById = new Map(layout.floors.map((floor) => [floor.id, floor]));
  const nodes: RouteNode[] = layout.nodes.map((node) => ({
    id: node.id,
    type: routeNodeType(node, entranceNodeIds),
    label: node.checkpoint?.display_name ?? node.label,
    environment: node.kind === 'outdoor_link' ? 'outdoor' : 'indoor',
    ...(node.kind === 'outdoor_link' ? {} : { buildingId: layout.building.id }),
    ...(layout.building.names.en?.text ? { buildingName: layout.building.names.en.text } : {}),
    ...(node.floor_id ? { floorId: node.floor_id } : {}),
    ...(node.checkpoint ? { qrCheckpointCode: node.checkpoint.id } : {}),
    ...(node.checkpoint?.facing_bearing_deg === null || node.checkpoint?.facing_bearing_deg === undefined
      ? {} : { facingBearingDeg: node.checkpoint.facing_bearing_deg }),
    ...(node.floor_id && floorById.has(node.floor_id) ? {
      floorOrder: floorById.get(node.floor_id)!.level_order,
      floorLabel: floorById.get(node.floor_id)!.label,
    } : {}),
    ...(node.arrival_view?.opening && node.arrival_view.what ? {
      arrivalView: { opening: node.arrival_view.opening, what: node.arrival_view.what },
    } : {}),
    ...(layout.landmarks.some((landmark) => landmark.near_node === node.id && landmark.side && landmark.durability === 'permanent') ? {
      landmarks: layout.landmarks
        .filter((landmark) => landmark.near_node === node.id && landmark.side && landmark.durability === 'permanent')
        .map(({ id, side, kind, description }) => ({ id, side: side!, kind, description })),
    } : {}),
    ...(() => {
      const space = layout.spaces.find((candidate) => candidate.entrance_node === node.id);
      return space ? { placeName: space.name_on_sign, ...(space.side_of_corridor ? { placeSide: space.side_of_corridor } : {}) } : {};
    })(),
    verification,
  }));
  const edges: RouteEdge[] = [];
  const omittedUnknownLengthEdges: string[] = [];

  for (const edge of layout.edges) {
    if (edge.length_m === null) {
      omittedUnknownLengthEdges.push(edge.id);
      continue;
    }
    const from = nodes.find((node) => node.id === edge.from);
    const to = nodes.find((node) => node.id === edge.to);
    edges.push({
      id: `layout:${layout.building.id}:${edge.id}`,
      fromNodeId: edge.from,
      toNodeId: edge.to,
      distanceMeters: edge.length_m,
      ...(edge.bearing_deg === null ? {} : { bearingDeg: edge.bearing_deg }),
      dimensionQuality: edge.dim_quality,
      crossesRoad: edge.tags.some((tag) => ['cross_road', 'road_crossing', 'vehicles'].includes(tag)),
      ...(layout.landmarks.some((landmark) => landmark.near_edge === edge.id && landmark.side && landmark.durability === 'permanent') ? {
        landmarks: layout.landmarks
          .filter((landmark) => landmark.near_edge === edge.id && landmark.side && landmark.durability === 'permanent')
          .map(({ id, side, kind, description }) => ({ id, side: side!, kind, description })),
      } : {}),
      connectionType: connectionTypeForTags(edge.tags, from?.environment === 'outdoor' || to?.environment === 'outdoor'),
      bidirectional: true,
      ...(edge.step_free === null ? {} : { stepFree: edge.step_free }),
      ...(edge.covered === null ? {} : { covered: edge.covered }),
      isAvailable: true,
      verification,
    });
  }

  for (const connector of layout.connectors) {
    const connectionType = connector.kind === 'stairs' ? 'stairs' : connector.kind === 'lift' ? 'elevator' : 'ramp';
    edges.push({
      id: `layout:${layout.building.id}:connector:${connector.id}`,
      fromNodeId: connector.node_bottom,
      toNodeId: connector.node_top,
      // Existing route edges require a numeric cost. Zero means vertical travel
      // is routable but intentionally excluded from the reported walking distance.
      distanceMeters: 0,
      connectionType,
      vertical: {
        floors: connector.floors,
        ...(connector.flights === null ? {} : { flights: connector.flights }),
        ...(connector.exit_bearing_deg === null ? {} : { exitBearingDeg: connector.exit_bearing_deg }),
        ...(connector.landing_turn === null ? {} : { landingTurn: connector.landing_turn }),
        ...(connector.to_floor_label ? { toFloorLabel: connector.to_floor_label } : {}),
      },
      bidirectional: true,
      ...(connector.step_free === null ? {} : { stepFree: connector.step_free }),
      isAvailable: true,
      verification,
    });
  }

  const canonicalOutdoorNodes = new Map((options.existingOutdoorNodes ?? []).map((node) => [node.id, node]));
  const unresolvedOutdoorReferences: string[] = [];
  for (const entrance of layout.entrances) {
    if (!entrance.outdoor_node_ref) continue;
    if (!canonicalOutdoorNodes.has(entrance.outdoor_node_ref) && !nodes.some((node) => node.id === entrance.outdoor_node_ref)) {
      unresolvedOutdoorReferences.push(entrance.outdoor_node_ref);
      continue;
    }
    edges.push({
      id: `layout:${layout.building.id}:entrance:${entrance.id}`,
      fromNodeId: entrance.outdoor_node_ref,
      toNodeId: entrance.node_id,
      distanceMeters: 0,
      connectionType: 'doorway',
      bidirectional: true,
      ...(entrance.accessible === null ? {} : { stepFree: entrance.accessible }),
      isAvailable: true,
      verification,
    });
  }

  return { nodes, edges, omittedUnknownLengthEdges, unresolvedOutdoorReferences, verticalTravelDistanceIncluded: false };
}
