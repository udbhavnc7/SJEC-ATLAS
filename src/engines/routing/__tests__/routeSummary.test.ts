import { describe, expect, it } from 'vitest';
import type { RouteNode } from '../../../types/atlas';
import { computeRoute } from '../../routing/astar';
import { summarizeRouteAccessibility, describeRouteAccessibility } from '../../routing/routeSummary';

const meta = {
  status: 'verified' as const,
  origin: 'campus_survey' as const,
  source: 'unit-test',
  updatedAt: '2026-11-29T00:00:00.000Z',
};

function node(id: string, extra: Partial<RouteNode> = {}): RouteNode {
  return {
    id,
    type: 'outdoor_junction',
    label: id,
    environment: 'outdoor',
    verification: meta,
    ...extra,
  };
}

describe('Phase 6A.3 — route accessibility summary', () => {
  it('counts covered, step-free, vertical, and transition data honestly', () => {
    const nodes = [
      node('o1', { environment: 'outdoor', coordinates: { lng: 74.898, lat: 12.91 } }),
      node('i1', { environment: 'indoor', buildingId: 'b1', floorId: 'f0', type: 'building_entrance' }),
      node('i2', { environment: 'indoor', buildingId: 'b1', floorId: 'f1', type: 'stairs_landing' }),
      node('o2', { environment: 'outdoor', coordinates: { lng: 74.899, lat: 12.91 } }),
    ];
    const edges = [
      {
        id: 'e1',
        fromNodeId: 'o1',
        toNodeId: 'i1',
        distanceMeters: 10,
        connectionType: 'doorway' as const,
        bidirectional: true,
        isAvailable: true,
        covered: true,
        stepFree: true,
        verification: meta,
      },
      {
        id: 'e2',
        fromNodeId: 'i1',
        toNodeId: 'i2',
        distanceMeters: 12,
        connectionType: 'stairs' as const,
        bidirectional: true,
        isAvailable: true,
        covered: true,
        stepFree: false,
        verification: meta,
      },
      {
        id: 'e3',
        fromNodeId: 'i2',
        toNodeId: 'o2',
        distanceMeters: 8,
        connectionType: 'doorway' as const,
        bidirectional: true,
        isAvailable: true,
        covered: false,
        stepFree: true,
        verification: meta,
      },
    ];

    const route = computeRoute(nodes, edges, 'o1', 'o2');
    expect(route.status).toBe('ok');

    const summary = summarizeRouteAccessibility(route, nodes);

    expect(summary.totalDistanceMeters).toBe(30);
    expect(summary.outdoorDistanceMeters).toBe(0);
    expect(summary.indoorDistanceMeters).toBe(30);
    expect(summary.coveredDistanceMeters).toBe(22);
    expect(summary.stepFreeDistanceMeters).toBe(18);
    expect(summary.stairCount).toBe(1);
    expect(summary.buildingEnterCount).toBe(1);
    expect(summary.buildingExitCount).toBe(1);
    expect(summary.floorChangeCount).toBe(1);
    expect(summary.hasUnsurveyedCovered).toBe(false);
    expect(summary.hasUnsurveyedStepFree).toBe(false);
    expect(summary.label).toBe('mixed');
  });

  it('is honest about unsurveyed data', () => {
    const nodes = [
      node('o1', { environment: 'outdoor', coordinates: { lng: 74.898, lat: 12.91 } }),
      node('i1', { environment: 'indoor', buildingId: 'b1', floorId: 'f0', type: 'building_entrance' }),
    ];
    const edges = [
      {
        id: 'e1',
        fromNodeId: 'o1',
        toNodeId: 'i1',
        distanceMeters: 10,
        connectionType: 'doorway' as const,
        bidirectional: true,
        isAvailable: true,
        verification: meta,
      },
    ];

    const route = computeRoute(nodes, edges, 'o1', 'i1');
    const summary = summarizeRouteAccessibility(route, nodes);

    expect(summary.hasUnsurveyedCovered).toBe(true);
    expect(summary.hasUnsurveyedStepFree).toBe(true);
    expect(summary.label).toBe('unsurveyed');
    expect(describeRouteAccessibility(summary)).toContain('Survey-pending');
  });

  it('labels a fully step-free and covered route correctly', () => {
    const nodes = [
      node('o1', { environment: 'outdoor', coordinates: { lng: 74.898, lat: 12.91 } }),
      node('o2', { environment: 'outdoor', coordinates: { lng: 74.899, lat: 12.91 } }),
    ];
    const edges = [
      {
        id: 'e1',
        fromNodeId: 'o1',
        toNodeId: 'o2',
        distanceMeters: 10,
        connectionType: 'outdoor_path' as const,
        bidirectional: true,
        isAvailable: true,
        covered: true,
        stepFree: true,
        verification: meta,
      },
    ];

    const route = computeRoute(nodes, edges, 'o1', 'o2');
    const summary = summarizeRouteAccessibility(route, nodes);

    expect(summary.label).toBe('step-free');
    expect(describeRouteAccessibility(summary)).toContain('Step-free route');
  });

  it('returns an unsurveyed label for an empty route', () => {
    const route = computeRoute([], [], 'a', 'b');
    const summary = summarizeRouteAccessibility(route, []);

    expect(summary.label).toBe('unsurveyed');
    expect(summary.totalDistanceMeters).toBe(0);
  });
});
