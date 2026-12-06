import { describe, expect, it } from 'vitest';
import { places } from '@/data/places';
import { routeEdges, routeNodes } from '@/data/routeGraph';
import { computeRoute } from '@/engines/routing/astar';
import {
  arrivalSummary,
  findNearestRecoveryNodes,
  stepLandmarkPrompt,
  stepTimeoutMs,
} from '../walkLandmarks';

describe('walk landmarks and recovery helpers', () => {
  it('finds up to 3 nearest recovery nodes from an indoor reference node', () => {
    const nearest = findNearestRecoveryNodes(routeNodes, 'node-admin-main-ent', 3);
    expect(nearest).toHaveLength(3);
    expect(nearest.every((node) => node.id !== 'node-admin-main-ent')).toBe(true);
    expect(nearest.some((node) => node.buildingId === 'bld-admin')).toBe(true);
  });

  it('returns landmark prompt for decision steps and null for straight outdoor walks', () => {
    const adminRoute = computeRoute(routeNodes, routeEdges, 'node-admin-main-ent', 'node-admin-sanjosh-hall', 'fastest');
    expect(adminRoute.status).toBe('ok');
    if (adminRoute.status !== 'ok') return;
    expect(stepLandmarkPrompt(adminRoute.steps[0], routeNodes)).toBeTruthy();

    const outdoor = computeRoute(routeNodes, routeEdges, 'node-main-gate', 'node-ab3-rm-3502', 'fastest');
    expect(outdoor.status).toBe('ok');
    if (outdoor.status !== 'ok') return;
    expect(stepLandmarkPrompt(outdoor.steps[0], routeNodes)).toBeNull();
  });

  it('builds arrival summary with canonical place when available', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-admin-main-ent', 'node-admin-sanjosh-hall', 'fastest');
    expect(route.status).toBe('ok');
    if (route.status !== 'ok') return;

    const summary = arrivalSummary(route, routeNodes, places);
    expect(summary.destinationNodeId).toBe('node-admin-sanjosh-hall');
    expect(summary.destinationLabel).toBe('Sanjosh Hall');
  });

  it('clamps step timeouts to a sensible walking window', () => {
    const route = computeRoute(routeNodes, routeEdges, 'node-admin-main-ent', 'node-admin-sanjosh-hall', 'fastest');
    expect(route.status).toBe('ok');
    if (route.status !== 'ok') return;
    const ms = stepTimeoutMs(route.steps[0]);
    expect(ms).toBeGreaterThanOrEqual(18_000);
    expect(ms).toBeLessThanOrEqual(60_000);
  });
});
