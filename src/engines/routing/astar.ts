import type { RouteEdge, RouteNode } from '../../types/atlas';
import type { ComputedRoute, RoutePreference, RouteStep } from '../../types/navigation';

interface AdjacencyEntry {
  toNodeId: string;
  edge: RouteEdge;
}

const WALK_SPEED_MPS = 1.2;

export function buildAdjacencyMap(
  nodes: RouteNode[],
  edges: RouteEdge[]
): { nodeMap: Map<string, RouteNode>; adjacency: Map<string, AdjacencyEntry[]> } {
  const nodeMap = new Map<string, RouteNode>();
  const adjacency = new Map<string, AdjacencyEntry[]>();

  for (const node of nodes) {
    nodeMap.set(node.id, node);
    adjacency.set(node.id, []);
  }

  for (const edge of edges) {
    if (!edge.isAvailable) continue;
    if (!nodeMap.has(edge.fromNodeId) || !nodeMap.has(edge.toNodeId)) continue;

    adjacency.get(edge.fromNodeId)!.push({ toNodeId: edge.toNodeId, edge });
    if (edge.bidirectional) {
      adjacency.get(edge.toNodeId)!.push({ toNodeId: edge.fromNodeId, edge });
    }
  }

  return { nodeMap, adjacency };
}

function getEdgeCost(edge: RouteEdge, preference: RoutePreference): number | null {
  if (!edge.isAvailable) return null;

  if (preference === 'avoid_stairs' && edge.connectionType === 'stairs') {
    return null;
  }
  if (preference === 'avoid_lifts' && edge.connectionType === 'elevator') {
    return null;
  }

  let cost = Math.max(edge.distanceMeters, 1);

  if (edge.connectionType === 'stairs') cost += 12;
  if (edge.connectionType === 'elevator') cost += 18;
  if (preference === 'covered' && edge.connectionType === 'outdoor_path' && edge.covered !== true) {
    cost *= 2.5;
  }

  return cost;
}

function heuristic(a: RouteNode, b: RouteNode): number {
  if (a.environment === 'outdoor' && b.environment === 'outdoor' && a.coordinates && b.coordinates) {
    const dLat = (b.coordinates.lat - a.coordinates.lat) * 111_320;
    const dLng = (b.coordinates.lng - a.coordinates.lng) * 111_320 * Math.cos((a.coordinates.lat * Math.PI) / 180);
    return Math.hypot(dLat, dLng);
  }
  if (a.environment === 'indoor' && b.environment === 'indoor' && a.floorId === b.floorId && a.svgPoint && b.svgPoint) {
    return Math.hypot(b.svgPoint.x - a.svgPoint.x, b.svgPoint.y - a.svgPoint.y) / 10;
  }
  return 0;
}

function buildRouteSteps(
  nodeIds: string[],
  edges: RouteEdge[],
  nodeMap: Map<string, RouteNode>
): RouteStep[] {
  const steps: RouteStep[] = [];

  for (let i = 0; i < edges.length; i++) {
    const fromNode = nodeMap.get(nodeIds[i])!;
    const toNode = nodeMap.get(nodeIds[i + 1])!;
    const edge = edges[i];

    let transitionType: RouteStep['transitionType'];
    let instruction = `Walk toward ${toNode.label}`;

    if (fromNode.environment === 'outdoor' && toNode.environment === 'indoor') {
      transitionType = 'enter_building';
      instruction = `Enter building via ${fromNode.label} into ${toNode.label}`;
    } else if (fromNode.environment === 'indoor' && toNode.environment === 'outdoor') {
      transitionType = 'exit_building';
      instruction = `Exit building toward ${toNode.label}`;
    } else if (edge.connectionType === 'stairs') {
      transitionType = 'floor_change';
      instruction = `Take the stairs from ${fromNode.label} to ${toNode.label}`;
    } else if (edge.connectionType === 'elevator') {
      transitionType = 'floor_change';
      instruction = `Take the lift from ${fromNode.label} to ${toNode.label}`;
    } else if (edge.connectionType === 'ramp') {
      instruction = `Follow the ramp toward ${toNode.label}`;
    } else if (i === edges.length - 1) {
      transitionType = 'arrive';
      instruction = `Arrive at ${toNode.label}`;
    }

    steps.push({
      index: i + 1,
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      instruction,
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

export function computeRoute(
  nodes: RouteNode[],
  edges: RouteEdge[],
  originNodeId: string,
  destinationNodeId: string,
  preference: RoutePreference = 'fastest'
): ComputedRoute {
  if (originNodeId === destinationNodeId) {
    return {
      status: 'same_node',
      originNodeId,
      destinationNodeId,
      preference,
      nodeIds: [originNodeId],
      edges: [],
      steps: [],
      totalDistanceMeters: 0,
      estimatedWalkMinutes: 0,
      isVerifiedStepFree: true,
      isVerifiedCovered: true,
      hasUnverifiedSegments: false,
    };
  }

  const { nodeMap, adjacency } = buildAdjacencyMap(nodes, edges);
  const startNode = nodeMap.get(originNodeId);
  const goalNode = nodeMap.get(destinationNodeId);

  if (!startNode || !goalNode) {
    return {
      status: 'no_verified_path',
      originNodeId,
      destinationNodeId,
      preference,
      nodeIds: [],
      edges: [],
      steps: [],
      totalDistanceMeters: 0,
      estimatedWalkMinutes: null,
      isVerifiedStepFree: false,
      isVerifiedCovered: false,
      hasUnverifiedSegments: true,
    };
  }

  const openSet = new Set<string>([originNodeId]);
  const cameFrom = new Map<string, { prevNodeId: string; edge: RouteEdge }>();
  const gScore = new Map<string, number>([[originNodeId, 0]]);
  const fScore = new Map<string, number>([[originNodeId, heuristic(startNode, goalNode)]]);

  while (openSet.size > 0) {
    let currentId = '';
    let lowestF = Infinity;
    for (const candidate of openSet) {
      const score = fScore.get(candidate) ?? Infinity;
      if (score < lowestF) {
        lowestF = score;
        currentId = candidate;
      }
    }

    if (currentId === destinationNodeId) {
      const pathNodeIds: string[] = [currentId];
      const pathEdges: RouteEdge[] = [];
      let cursor = currentId;

      while (cameFrom.has(cursor)) {
        const entry = cameFrom.get(cursor)!;
        pathEdges.unshift(entry.edge);
        pathNodeIds.unshift(entry.prevNodeId);
        cursor = entry.prevNodeId;
      }

      const totalDistanceMeters = Math.round(
        pathEdges.reduce((sum, e) => sum + e.distanceMeters, 0)
      );
      const hasUnverifiedSegments = pathEdges.some(
        (e) => e.verification.status !== 'verified'
      );
      const isVerifiedStepFree = pathEdges.every((e) => e.stepFree === true);
      const outdoorEdges = pathEdges.filter((e) => e.connectionType === 'outdoor_path');
      const isVerifiedCovered =
        outdoorEdges.length === 0 || outdoorEdges.every((e) => e.covered === true);

      const estimatedWalkMinutes =
        totalDistanceMeters > 0
          ? Math.max(1, Math.ceil(totalDistanceMeters / (WALK_SPEED_MPS * 60)))
          : null;

      return {
        status: 'ok',
        originNodeId,
        destinationNodeId,
        preference,
        nodeIds: pathNodeIds,
        edges: pathEdges,
        steps: buildRouteSteps(pathNodeIds, pathEdges, nodeMap),
        totalDistanceMeters,
        estimatedWalkMinutes,
        isVerifiedStepFree,
        isVerifiedCovered,
        hasUnverifiedSegments,
      };
    }

    openSet.delete(currentId);
    const currentG = gScore.get(currentId) ?? Infinity;

    for (const neighbor of adjacency.get(currentId) ?? []) {
      const edgeCost = getEdgeCost(neighbor.edge, preference);
      if (edgeCost === null) continue;

      const tentativeG = currentG + edgeCost;
      if (tentativeG < (gScore.get(neighbor.toNodeId) ?? Infinity)) {
        cameFrom.set(neighbor.toNodeId, { prevNodeId: currentId, edge: neighbor.edge });
        gScore.set(neighbor.toNodeId, tentativeG);
        fScore.set(
          neighbor.toNodeId,
          tentativeG + heuristic(nodeMap.get(neighbor.toNodeId)!, goalNode)
        );
        openSet.add(neighbor.toNodeId);
      }
    }
  }

  return {
    status: 'no_verified_path',
    originNodeId,
    destinationNodeId,
    preference,
    nodeIds: [],
    edges: [],
    steps: [],
    totalDistanceMeters: 0,
    estimatedWalkMinutes: null,
    isVerifiedStepFree: false,
    isVerifiedCovered: false,
    hasUnverifiedSegments: true,
  };
}
