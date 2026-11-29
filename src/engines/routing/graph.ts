import type { RouteEdge, RouteNode } from '../../types/atlas';

/**
 * Pure adjacency representation of the unified outdoor + indoor campus graph.
 * Zero React / DOM dependencies so it can be unit-tested and reused by the
 * future Supabase-backed data repository without changes.
 */
export interface AdjacencyEntry {
  toNodeId: string;
  edge: RouteEdge;
}

export interface RouteGraph {
  nodeMap: Map<string, RouteNode>;
  adjacency: Map<string, AdjacencyEntry[]>;
}

export interface BuildGraphOptions {
  /**
   * When true, edges marked `isAvailable === false` are kept in the adjacency
   * list (callers can then explain *why* a route is unavailable). The default
   * is to skip them so A* can never traverse a closed corridor/lift.
   */
  includeClosedEdges?: boolean;
}

export function buildRouteGraph(
  nodes: RouteNode[],
  edges: RouteEdge[],
  options: BuildGraphOptions = {}
): RouteGraph {
  const { includeClosedEdges = false } = options;
  const nodeMap = new Map<string, RouteNode>();
  const adjacency = new Map<string, AdjacencyEntry[]>();

  for (const node of nodes) {
    nodeMap.set(node.id, node);
    adjacency.set(node.id, []);
  }

  for (const edge of edges) {
    if (!includeClosedEdges && edge.isAvailable === false) continue;
    if (!nodeMap.has(edge.fromNodeId) || !nodeMap.has(edge.toNodeId)) continue;

    adjacency.get(edge.fromNodeId)!.push({ toNodeId: edge.toNodeId, edge });
    if (edge.bidirectional) {
      adjacency.get(edge.toNodeId)!.push({ toNodeId: edge.fromNodeId, edge });
    }
  }

  return { nodeMap, adjacency };
}

export function getNeighbors(graph: RouteGraph, nodeId: string): AdjacencyEntry[] {
  return graph.adjacency.get(nodeId) ?? [];
}

export function getNode(graph: RouteGraph, nodeId: string): RouteNode | undefined {
  return graph.nodeMap.get(nodeId);
}

/**
 * Returns every edge touching a node (in either direction). Useful for
 * temporary-closure admin screens and for explaining unavailable routes.
 */
export function getEdgesForNode(graph: RouteGraph, nodeId: string): RouteEdge[] {
  return getNeighbors(graph, nodeId).map((entry) => entry.edge);
}
