import { describe, expect, it } from 'vitest';
import { routeEdges, routeNodes } from '../../../data/routeGraph';
import { computeRoute } from '../astar';

describe('SJEC ATLAS Unified A* Routing Engine', () => {
  it('routes outdoor-to-indoor multi-floor from Main Gate to Room 3502', () => {
    const result = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-ab3-rm-3502', 'fastest');
    expect(result.status).toBe('ok');
    expect(result.nodeIds[0]).toBe('node-main-gate');
    expect(result.nodeIds.at(-1)).toBe('node-ab3-rm-3502');
    expect(result.steps.some((s) => s.transitionType === 'enter_building')).toBe(true);
    expect(result.steps.some((s) => s.transitionType === 'floor_change')).toBe(true);
  });

  it('respects avoid_stairs by selecting elevator transition', () => {
    const result = computeRoute(routeNodes, routeEdges, 'node-ab3-prerana', 'node-ab3-rm-3502', 'avoid_stairs');
    expect(result.status).toBe('ok');
    expect(result.edges.every((e) => e.connectionType !== 'stairs')).toBe(true);
    expect(result.edges.some((e) => e.connectionType === 'elevator')).toBe(true);
  });

  it('respects avoid_lifts by selecting staircase transition', () => {
    const result = computeRoute(routeNodes, routeEdges, 'node-ab3-prerana', 'node-ab3-rm-3502', 'avoid_lifts');
    expect(result.status).toBe('ok');
    expect(result.edges.every((e) => e.connectionType !== 'elevator')).toBe(true);
    expect(result.edges.some((e) => e.connectionType === 'stairs')).toBe(true);
  });

  it('returns no_verified_path cleanly when both vertical connectors are closed', () => {
    const closedEdges = routeEdges.map((e) =>
      e.connectionType === 'stairs' || e.connectionType === 'elevator'
        ? { ...e, isAvailable: false }
        : e
    );
    const result = computeRoute(routeNodes, closedEdges, 'node-ab3-prerana', 'node-ab3-rm-3502', 'fastest');
    expect(result.status).toBe('no_verified_path');
  });
});
