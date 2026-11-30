import type { RouteEdge, RouteNode } from '../../types/atlas';
import type { ComputedRoute, RoutePreference } from '../../types/navigation';
import { buildRouteGraph } from './graph';
import {
  DEFAULT_WALK_SPEED_MPS,
  computeRouteQuality,
  describePreferenceFallback,
  estimateWalkMinutes,
  getEdgeCost,
  getHeuristicCost,
} from './costModel';
import { buildRouteSteps } from './instructions';
import { generateRouteManeuvers } from './maneuvers';

export interface ComputeRouteOptions {
  walkSpeedMps?: number;
}

interface SolvedPath {
  nodeIds: string[];
  edges: RouteEdge[];
}

interface QueueItem {
  nodeId: string;
  fScore: number;
  order: number;
}

/**
 * Minimal binary min-heap so A* stays O(E log V) even if the surveyed graph
 * grows to thousands of nodes. Ties break by insertion order for determinism.
 */
class MinHeap {
  private items: QueueItem[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: QueueItem): void {
    this.items.push(item);
    this.bubbleUp(this.items.length - 1);
  }

  pop(): QueueItem | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      this.bubbleDown(0);
    }
    return top;
  }

  private isLess(a: QueueItem, b: QueueItem): boolean {
    if (a.fScore !== b.fScore) return a.fScore < b.fScore;
    return a.order < b.order;
  }

  private bubbleUp(index: number): void {
    let current = index;
    while (current > 0) {
      const parent = Math.floor((current - 1) / 2);
      if (!this.isLess(this.items[current], this.items[parent])) break;
      [this.items[current], this.items[parent]] = [this.items[parent], this.items[current]];
      current = parent;
    }
  }

  private bubbleDown(index: number): void {
    let current = index;
    for (;;) {
      const left = current * 2 + 1;
      const right = current * 2 + 2;
      let smallest = current;

      if (left < this.items.length && this.isLess(this.items[left], this.items[smallest])) {
        smallest = left;
      }
      if (right < this.items.length && this.isLess(this.items[right], this.items[smallest])) {
        smallest = right;
      }
      if (smallest === current) break;

      [this.items[current], this.items[smallest]] = [this.items[smallest], this.items[current]];
      current = smallest;
    }
  }
}

function solvePath(
  nodes: RouteNode[],
  edges: RouteEdge[],
  originNodeId: string,
  destinationNodeId: string,
  preference: RoutePreference
): SolvedPath | null {
  const graph = buildRouteGraph(nodes, edges);
  const startNode = graph.nodeMap.get(originNodeId);
  const goalNode = graph.nodeMap.get(destinationNodeId);
  if (!startNode || !goalNode) return null;

  const openSet = new MinHeap();
  const cameFrom = new Map<string, { prevNodeId: string; edge: RouteEdge }>();
  const gScore = new Map<string, number>([[originNodeId, 0]]);
  const closed = new Set<string>();
  let order = 0;

  openSet.push({
    nodeId: originNodeId,
    fScore: getHeuristicCost(startNode, goalNode),
    order: order++,
  });

  while (openSet.size > 0) {
    const current = openSet.pop()!;
    if (closed.has(current.nodeId)) continue;
    if (current.nodeId === destinationNodeId) {
      const nodeIds: string[] = [current.nodeId];
      const pathEdges: RouteEdge[] = [];
      let cursor = current.nodeId;

      while (cameFrom.has(cursor)) {
        const entry = cameFrom.get(cursor)!;
        pathEdges.unshift(entry.edge);
        nodeIds.unshift(entry.prevNodeId);
        cursor = entry.prevNodeId;
      }

      return { nodeIds, edges: pathEdges };
    }

    closed.add(current.nodeId);
    const currentG = gScore.get(current.nodeId) ?? Infinity;

    for (const neighbor of graph.adjacency.get(current.nodeId) ?? []) {
      if (closed.has(neighbor.toNodeId)) continue;

      const stepCost = getEdgeCost(neighbor.edge, preference);
      if (stepCost === null) continue;

      const tentativeG = currentG + stepCost;
      if (tentativeG >= (gScore.get(neighbor.toNodeId) ?? Infinity)) continue;

      const neighborNode = graph.nodeMap.get(neighbor.toNodeId);
      if (!neighborNode) continue;

      cameFrom.set(neighbor.toNodeId, { prevNodeId: current.nodeId, edge: neighbor.edge });
      gScore.set(neighbor.toNodeId, tentativeG);
      openSet.push({
        nodeId: neighbor.toNodeId,
        fScore: tentativeG + getHeuristicCost(neighborNode, goalNode),
        order: order++,
      });
    }
  }

  return null;
}

function noPathResult(
  originNodeId: string,
  destinationNodeId: string,
  preference: RoutePreference,
  warnings: string[]
): ComputedRoute {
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
    warnings,
    fallbackApplied: false,
  };
}

/**
 * Deterministic A* over the unified outdoor + indoor graph.
 *
 * Preference handling:
 * - `avoid_stairs` / `avoid_lifts` first try the strict graph. If the strict
 *   constraint disconnects the route, we fall back to `fastest` and attach an
 *   explicit warning instead of silently pretending the route is accessible.
 * - `covered` prefers covered outdoor edges but never hides uncovered segments.
 */
export function computeRoute(
  nodes: RouteNode[],
  edges: RouteEdge[],
  originNodeId: string,
  destinationNodeId: string,
  preference: RoutePreference = 'fastest',
  options: ComputeRouteOptions = {}
): ComputedRoute {
  const walkSpeedMps = options.walkSpeedMps ?? DEFAULT_WALK_SPEED_MPS;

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
      warnings: [],
      fallbackApplied: false,
    };
  }

  const graph = buildRouteGraph(nodes, edges);
  if (!graph.nodeMap.has(originNodeId) || !graph.nodeMap.has(destinationNodeId)) {
    return noPathResult(originNodeId, destinationNodeId, preference, [
      'Origin or destination is not part of the surveyed route graph.',
    ]);
  }

  const warnings: string[] = [];
  let fallbackApplied = false;
  let solved = solvePath(nodes, edges, originNodeId, destinationNodeId, preference);

  if (!solved && (preference === 'avoid_stairs' || preference === 'avoid_lifts')) {
    solved = solvePath(nodes, edges, originNodeId, destinationNodeId, 'fastest');
    if (solved) {
      fallbackApplied = true;
      const warning = describePreferenceFallback(preference, solved.edges);
      if (warning) warnings.push(warning);
    }
  }

  if (!solved) {
    return noPathResult(originNodeId, destinationNodeId, preference, [
      ...warnings,
      'No connected route exists between these points with the selected preference.',
    ]);
  }

  const quality = computeRouteQuality(solved.edges);
  const totalDistanceMeters = Math.round(
    solved.edges.reduce((sum, edge) => sum + edge.distanceMeters, 0)
  );

  if (preference === 'avoid_stairs' && !fallbackApplied && !quality.isVerifiedStepFree) {
    warnings.push(
      'This route avoids stairs, but some segments are not yet surveyed as verified step-free.'
    );
  }

  if (preference === 'covered') {
    const uncoveredWarning = describePreferenceFallback('covered', solved.edges);
    if (uncoveredWarning) warnings.push(uncoveredWarning);
  }

  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const maneuverGeneration = generateRouteManeuvers(solved.nodeIds, solved.edges, nodeMap);
  warnings.push(...maneuverGeneration.gaps);

  return {
    status: 'ok',
    originNodeId,
    destinationNodeId,
    preference,
    nodeIds: solved.nodeIds,
    edges: solved.edges,
    steps: buildRouteSteps(solved.nodeIds, solved.edges, nodeMap, maneuverGeneration),
    totalDistanceMeters,
    estimatedWalkMinutes: estimateWalkMinutes(solved.edges, walkSpeedMps),
    isVerifiedStepFree: quality.isVerifiedStepFree,
    isVerifiedCovered: quality.isVerifiedCovered,
    hasUnverifiedSegments: quality.hasUnverifiedSegments,
    warnings,
    fallbackApplied,
  };
}
