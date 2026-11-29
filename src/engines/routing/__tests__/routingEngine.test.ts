import { describe, expect, it } from 'vitest';
import type { RouteEdge, RouteNode } from '../../../types/atlas';
import { routeEdges, routeNodes } from '../../../data/routeGraph';
import { computeRoute } from '../astar';
import { buildRouteGraph, getNeighbors } from '../graph';
import { computeRouteQuality, estimateWalkMinutes, getEdgeCost } from '../costModel';
import { computeTurnDirection, groupRouteSegments } from '../instructions';

const verifiedMeta = {
  status: 'verified' as const,
  origin: 'campus_survey' as const,
  source: 'unit-test',
  updatedAt: '2026-11-29T00:00:00.000Z',
};

function makeNode(
  id: string,
  environment: 'outdoor' | 'indoor' = 'outdoor',
  extra: Partial<RouteNode> = {}
): RouteNode {
  return {
    id,
    type: environment === 'outdoor' ? 'outdoor_junction' : 'indoor_junction',
    label: id,
    environment,
    verification: verifiedMeta,
    ...extra,
  };
}

function makeEdge(
  id: string,
  fromNodeId: string,
  toNodeId: string,
  distanceMeters: number,
  connectionType: RouteEdge['connectionType'] = 'outdoor_path',
  extra: Partial<RouteEdge> = {}
): RouteEdge {
  return {
    id,
    fromNodeId,
    toNodeId,
    distanceMeters,
    connectionType,
    bidirectional: true,
    isAvailable: true,
    verification: verifiedMeta,
    ...extra,
  };
}

describe('Phase 4 — unified outdoor/indoor A* routing engine', () => {
  it('routes outdoor-only from Main Gate to Lassi Cafe', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-lassi-cafe');

    expect(route.status).toBe('ok');
    expect(route.nodeIds[0]).toBe('node-main-gate');
    expect(route.nodeIds.at(-1)).toBe('node-lassi-cafe');
    expect(route.edges.every((edge) => edge.connectionType === 'outdoor_path')).toBe(true);
    expect(route.totalDistanceMeters).toBe(275);
    expect(route.estimatedWalkMinutes).toBeGreaterThanOrEqual(4);
    expect(route.steps[0].instruction).toMatch(/^Head toward /);
  });

  it('routes outdoor → building entrance → multi-floor indoor → room', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-ab3-rm-3502');

    expect(route.status).toBe('ok');
    expect(route.nodeIds[0]).toBe('node-main-gate');
    expect(route.nodeIds.at(-1)).toBe('node-ab3-rm-3502');

    const transitions = route.steps.map((step) => step.transitionType);
    expect(transitions).toContain('enter_building');
    expect(transitions).toContain('floor_change');
    expect(transitions).toContain('arrive');
    expect(route.steps.at(-1)?.instruction).toBe(
      'Arrive at Room 3502 — CS01 / NoSQL / SSCD Lab'
    );
  });

  it('routes indoor-to-indoor across floors (Prerana Hall → Room 3502)', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-ab3-prerana', 'node-ab3-rm-3502');

    expect(route.status).toBe('ok');
    expect(route.steps.every((step) => step.environment === 'indoor')).toBe(true);
    expect(route.steps.some((step) => step.transitionType === 'floor_change')).toBe(true);
    expect(route.nodeIds).toContain('node-ab3-f5-corridor');
  });

  it('avoid_stairs selects a lift route and never labels it verified step-free', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-ab3-prerana', 'node-ab3-rm-3502', 'avoid_stairs');

    expect(route.status).toBe('ok');
    expect(route.edges.every((edge) => edge.connectionType !== 'stairs')).toBe(true);
    expect(route.edges.some((edge) => edge.connectionType === 'elevator')).toBe(true);
    expect(route.isVerifiedStepFree).toBe(false);
    expect(route.warnings?.some((warning) => /step-free/i.test(warning))).toBe(true);
  });

  it('avoid_lifts selects a staircase route', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-ab3-prerana', 'node-ab3-rm-3502', 'avoid_lifts');

    expect(route.status).toBe('ok');
    expect(route.edges.every((edge) => edge.connectionType !== 'elevator')).toBe(true);
    expect(route.edges.some((edge) => edge.connectionType === 'stairs')).toBe(true);
  });

  it('falls back to fastest with an explicit warning when no step-free path exists', () => {
    const nodes = [
      makeNode('a', 'indoor', { floorId: 'f1' }),
      makeNode('b', 'indoor', { floorId: 'f2' }),
    ];
    const edges = [makeEdge('a-b', 'a', 'b', 10, 'stairs', { stepFree: false })];

    const route = computeRoute(nodes, edges, 'a', 'b', 'avoid_stairs');

    expect(route.status).toBe('ok');
    expect(route.fallbackApplied).toBe(true);
    expect(route.warnings?.length).toBeGreaterThan(0);
    expect(route.edges[0].connectionType).toBe('stairs');
  });

  it('reroutes around a temporarily closed edge', () => {
    const nodes = [
      makeNode('a'),
      makeNode('b'),
      makeNode('c'),
      makeNode('d'),
    ];
    const edges = [
      makeEdge('a-b', 'a', 'b', 10),
      makeEdge('b-c', 'b', 'c', 10, 'outdoor_path', { isAvailable: false }),
      makeEdge('a-d', 'a', 'd', 14),
      makeEdge('d-c', 'd', 'c', 14),
    ];

    const route = computeRoute(nodes, edges, 'a', 'c');

    expect(route.status).toBe('ok');
    expect(route.nodeIds).toEqual(['a', 'd', 'c']);
    expect(route.edges.every((edge) => edge.isAvailable)).toBe(true);
  });

  it('returns no_verified_path cleanly for disconnected nodes', () => {
    const nodes = [makeNode('a'), makeNode('b'), makeNode('island')];
    const edges = [makeEdge('a-b', 'a', 'b', 10)];

    const route = computeRoute(nodes, edges, 'a', 'island');

    expect(route.status).toBe('no_verified_path');
    expect(route.nodeIds).toEqual([]);
    expect(route.warnings?.length).toBeGreaterThan(0);
  });

  it('emits exit_building when leaving a building', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-ab3-rm-3502', 'node-lassi-cafe');

    expect(route.status).toBe('ok');
    expect(route.steps.some((step) => step.transitionType === 'exit_building')).toBe(true);
    expect(route.steps.at(-1)?.instruction).toBe('Arrive at Lassi Cafe & Cafeteria (Josarena)');
  });

  it('handles same-node requests without crashing', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-main-gate');

    expect(route.status).toBe('same_node');
    expect(route.totalDistanceMeters).toBe(0);
    expect(route.steps).toEqual([]);
  });

  it('prefers covered outdoor edges when surveyed', () => {
    const nodes = [makeNode('a'), makeNode('b'), makeNode('c'), makeNode('d')];
    const edges = [
      makeEdge('a-b', 'a', 'b', 40, 'outdoor_path', { covered: false }),
      makeEdge('b-c', 'b', 'c', 40, 'outdoor_path', { covered: false }),
      makeEdge('a-d', 'a', 'd', 60, 'outdoor_path', { covered: true }),
      makeEdge('d-c', 'd', 'c', 60, 'outdoor_path', { covered: true }),
    ];

    const route = computeRoute(nodes, edges, 'a', 'c', 'covered');

    expect(route.status).toBe('ok');
    expect(route.nodeIds).toEqual(['a', 'd', 'c']);
    expect(route.isVerifiedCovered).toBe(true);
    expect(route.warnings ?? []).not.toContain(
      'No fully covered route is surveyed yet. Showing the fastest available route with uncovered outdoor segments.'
    );
  });

  it('warns honestly when a covered route still includes uncovered outdoor edges', () => {
    const nodes = [makeNode('a'), makeNode('b')];
    const edges = [makeEdge('a-b', 'a', 'b', 20, 'outdoor_path', { covered: false })];

    const route = computeRoute(nodes, edges, 'a', 'b', 'covered');

    expect(route.status).toBe('ok');
    expect(route.isVerifiedCovered).toBe(false);
    expect(route.warnings?.some((warning) => /covered/i.test(warning))).toBe(true);
  });
});

describe('Phase 4 — pure graph and cost helpers', () => {
  it('builds bidirectional adjacency and skips closed edges by default', () => {
    const nodes = [makeNode('a'), makeNode('b')];
    const edges = [makeEdge('a-b', 'a', 'b', 10, 'outdoor_path', { isAvailable: false })];

    const openGraph = buildRouteGraph(nodes, edges);
    expect(getNeighbors(openGraph, 'a')).toHaveLength(0);

    const fullGraph = buildRouteGraph(nodes, edges, { includeClosedEdges: true });
    expect(getNeighbors(fullGraph, 'a')).toHaveLength(1);
    expect(getNeighbors(fullGraph, 'b')).toHaveLength(1);
  });

  it('computes preference-specific edge costs', () => {
    const stairs = makeEdge('s', 'a', 'b', 10, 'stairs');

    expect(getEdgeCost(stairs, 'fastest')).toBe(22);
    expect(getEdgeCost(stairs, 'avoid_stairs')).toBeNull();
    expect(getEdgeCost(stairs, 'avoid_lifts')).toBe(22);
  });

  it('only reports verified step-free when every edge is explicitly step-free', () => {
    const stepFree = [
      makeEdge('a', 'x', 'y', 5, 'corridor', { stepFree: true }),
      makeEdge('b', 'y', 'z', 5, 'corridor', { stepFree: true }),
    ];
    const partly = [
      makeEdge('a', 'x', 'y', 5, 'corridor', { stepFree: true }),
      makeEdge('b', 'y', 'z', 5, 'corridor'),
    ];

    expect(computeRouteQuality(stepFree).isVerifiedStepFree).toBe(true);
    expect(computeRouteQuality(partly).isVerifiedStepFree).toBe(false);
  });

  it('adds vertical transition buffers to the honest walk estimate', () => {
    const flat = [makeEdge('a', 'x', 'y', 60, 'outdoor_path')];
    const stairs = [makeEdge('b', 'x', 'y', 60, 'stairs')];

    expect(estimateWalkMinutes(flat)).toBe(1);
    expect(estimateWalkMinutes(stairs)).toBe(2);
  });

  it('computes left/right turns from SVG geometry without guessing', () => {
    const start = makeNode('start', 'indoor', { svgPoint: { x: 0, y: 100 } });
    const corner = makeNode('corner', 'indoor', { svgPoint: { x: 0, y: 0 } });
    const left = makeNode('left', 'indoor', { svgPoint: { x: 100, y: 0 } });
    const right = makeNode('right', 'indoor', { svgPoint: { x: -100, y: 0 } });

    expect(computeTurnDirection(start, corner, left)).toBe('right');
    expect(computeTurnDirection(start, corner, right)).toBe('left');
    expect(computeTurnDirection(start, corner, start)).toBe('u_turn');
  });

  it('groups route steps into outdoor and per-floor segments', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-ab3-rm-3502');
    const segments = groupRouteSegments(route.steps);

    expect(segments.length).toBeGreaterThanOrEqual(3);
    expect(segments[0].environment).toBe('outdoor');
    expect(segments.some((segment) => segment.floorId === 'flr-ab3-5')).toBe(true);
    expect(segments.reduce((sum, segment) => sum + segment.stepIndices.length, 0)).toBe(
      route.steps.length
    );
  });
});
