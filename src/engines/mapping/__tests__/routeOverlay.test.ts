import { describe, expect, it } from 'vitest';
import type { RouteEdge, RouteNode } from '../../../types/atlas';
import { routeEdges, routeNodes } from '../../../data/routeGraph';
import { computeRoute } from '../../routing/astar';
import {
  buildIndoorRouteOverlays,
  buildRouteBounds,
  buildRouteGeoJson,
  getIndoorRouteOverlayForFloor,
  getRouteFloorSequence,
} from '../routeOverlay';

const meta = {
  status: 'verified' as const,
  origin: 'campus_survey' as const,
  source: 'unit-test',
  updatedAt: '2026-11-29T00:00:00.000Z',
};

function makeNode(
  id: string,
  environment: 'outdoor' | 'indoor',
  extra: Partial<RouteNode> = {}
): RouteNode {
  return {
    id,
    type: environment === 'outdoor' ? 'outdoor_junction' : 'indoor_junction',
    label: id,
    environment,
    verification: meta,
    ...extra,
  };
}

function makeEdge(
  id: string,
  fromNodeId: string,
  toNodeId: string,
  distanceMeters: number,
  connectionType: RouteEdge['connectionType'] = 'outdoor_path'
): RouteEdge {
  return {
    id,
    fromNodeId,
    toNodeId,
    distanceMeters,
    connectionType,
    bidirectional: true,
    isAvailable: true,
    verification: meta,
  };
}

describe('Phase 4.3 — outdoor route GeoJSON', () => {
  it('builds a single outdoor LineString from Main Gate to the AB-III entrance', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-ab3-rm-3502');
    const geojson = buildRouteGeoJson(route, routeNodes);

    expect(geojson.type).toBe('FeatureCollection');
    expect(geojson.features).toHaveLength(1);

    const originNode = routeNodes.find((node) => node.id === 'node-main-gate')!;
    const feature = geojson.features[0];
    expect(feature.geometry.type).toBe('LineString');
    expect(feature.geometry.coordinates.length).toBeGreaterThanOrEqual(2);
    // Derived from the canonical survey data so a resurvey never breaks the test.
    expect(feature.geometry.coordinates[0]).toEqual([
      originNode.coordinates!.lng,
      originNode.coordinates!.lat,
    ]);
    expect(feature.properties.preference).toBe('fastest');
    expect(feature.properties.distanceMeters).toBeGreaterThan(0);
  });

  it('never draws a straight line through a building', () => {
    const nodes = [
      makeNode('o1', 'outdoor', { coordinates: { lng: 74.898, lat: 12.91 } }),
      makeNode('o2', 'outdoor', { coordinates: { lng: 74.8985, lat: 12.91 } }),
      makeNode('i1', 'indoor', { buildingId: 'b1', floorId: 'f1', svgPoint: { x: 0, y: 0 } }),
      makeNode('o3', 'outdoor', { coordinates: { lng: 74.899, lat: 12.91 } }),
      makeNode('o4', 'outdoor', { coordinates: { lng: 74.8995, lat: 12.91 } }),
    ];
    const edges = [
      makeEdge('o1-o2', 'o1', 'o2', 50),
      makeEdge('o2-i1', 'o2', 'i1', 5, 'doorway'),
      makeEdge('i1-o3', 'i1', 'o3', 5, 'doorway'),
      makeEdge('o3-o4', 'o3', 'o4', 50),
    ];

    const route = computeRoute(nodes, edges, 'o1', 'o4');
    const geojson = buildRouteGeoJson(route, nodes);

    expect(geojson.features).toHaveLength(2);
    expect(geojson.features.every((feature) => feature.geometry.coordinates.length === 2)).toBe(
      true
    );
    // The indoor gap is preserved: the first run ends before the building and
    // the second run begins after it.
    expect(geojson.features[0].geometry.coordinates.at(-1)).toEqual([74.8985, 12.91]);
    expect(geojson.features[1].geometry.coordinates[0]).toEqual([74.899, 12.91]);
  });

  it('returns no features for unavailable routes', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-main-gate');
    expect(buildRouteGeoJson(route, routeNodes).features).toEqual([]);
  });

  it('computes map bounds for outdoor routes', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-lassi-cafe');
    const bounds = buildRouteBounds(route, routeNodes);

    expect(bounds).not.toBeNull();
    expect(bounds![0][0]).toBeLessThan(bounds![1][0]);
    expect(bounds![0][1]).toBeLessThan(bounds![1][1]);
  });
});

describe('Phase 4.3 — indoor per-floor SVG overlays', () => {
  it('splits the AB-III route into Ground and Floor 5 overlays', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-ab3-rm-3502');
    const overlays = buildIndoorRouteOverlays(route, routeNodes);

    expect(overlays.map((overlay) => overlay.floorId)).toEqual(['flr-ab3-0', 'flr-ab3-5']);

    const ground = overlays[0];
    expect(ground.buildingId).toBe('bld-ab3');
    expect(ground.startsAtEntrance).toBe(true);
    expect(ground.points.length).toBeGreaterThanOrEqual(2);

    const destinationNode = routeNodes.find((node) => node.id === 'node-ab3-rm-3502')!;
    const floor5 = overlays[1];
    expect(floor5.endsAtDestination).toBe(true);
    expect(floor5.points.at(-1)).toEqual(destinationNode.svgPoint);
    expect(floor5.hasIncompleteGeometry).toBe(false);
  });

  it('returns the overlay for a single floor', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-ab3-rm-3502');
    const overlay = getIndoorRouteOverlayForFloor(route, routeNodes, 'flr-ab3-5');

    expect(overlay).not.toBeNull();
    expect(overlay!.points.length).toBeGreaterThan(1);
    expect(getIndoorRouteOverlayForFloor(route, routeNodes, 'flr-missing')).toBeNull();
  });

  it('has no indoor overlays for an outdoor-only route', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-lassi-cafe');
    expect(buildIndoorRouteOverlays(route, routeNodes)).toEqual([]);
  });

  it('flags partial geometry honestly when a node lacks an SVG point', () => {
    const nodes = [
      makeNode('o1', 'outdoor', { coordinates: { lng: 74.898, lat: 12.91 } }),
      makeNode('i1', 'indoor', { buildingId: 'b1', floorId: 'f1' }),
      makeNode('i2', 'indoor', { buildingId: 'b1', floorId: 'f1', svgPoint: { x: 40, y: 40 } }),
    ];
    const edges = [
      makeEdge('o1-i1', 'o1', 'i1', 5, 'doorway'),
      makeEdge('i1-i2', 'i1', 'i2', 8, 'corridor'),
    ];

    const route = computeRoute(nodes, edges, 'o1', 'i2');
    const overlays = buildIndoorRouteOverlays(route, nodes);

    expect(overlays).toHaveLength(1);
    expect(overlays[0].hasIncompleteGeometry).toBe(true);
    expect(overlays[0].points).toEqual([{ x: 40, y: 40 }]);
  });

  it('lists the floor sequence for the segment switcher', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-ab3-rm-3502');

    expect(getRouteFloorSequence(route, routeNodes)).toEqual([
      { buildingId: 'bld-ab3', floorId: 'flr-ab3-0' },
      { buildingId: 'bld-ab3', floorId: 'flr-ab3-5' },
    ]);
  });
});
