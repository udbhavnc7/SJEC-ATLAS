import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildings, places, routeEdges, routeNodes } from '../../../data';
import {
  buildBuildingsGeoJson,
  buildCampusSceneGeoJson,
  buildEntrancesGeoJson,
  buildPathwaysGeoJson,
  buildPlacesGeoJson,
  buildStartPointGeoJson,
} from '../geojsonBuilders';
import { parseExploreUrl, serializeExploreUrl } from '../urlState';

describe('SJEC ATLAS GeoJSON Builders & URL State', () => {
  it('builds building footprint polygons with indoor indicators', () => {
    const fc = buildBuildingsGeoJson(buildings, 'bld-ab3');
    const visibleBuildingCount = buildings.filter((building) => building.id !== 'bld-depot').length;
    expect(fc.features).toHaveLength(visibleBuildingCount);

    const ab3 = fc.features.find((f) => f.properties.id === 'bld-ab3');
    expect(ab3?.geometry.type).toBe('Polygon');
    expect(ab3?.properties.selected).toBe(true);
    expect(ab3?.properties.hasIndoorMap).toBe(true);
    expect(ab3?.properties.label).toContain('AB-III');
    expect(ab3?.properties.height).toBeGreaterThan(0);
  });

  it('builds outdoor pathways and building entrance points', () => {
    const paths = buildPathwaysGeoJson(routeNodes, routeEdges);
    expect(paths.features.length).toBeGreaterThan(0);
    expect(paths.features.every((f) => f.geometry.type === 'LineString')).toBe(true);

    const entrances = buildEntrancesGeoJson(buildings, routeNodes);
    expect(entrances.features.length).toBeGreaterThan(0);
  });

  it('synchronizes place GeoJSON features with category filters', () => {
    const foodOnly = buildPlacesGeoJson(places, buildings, ['food'], 'plc-lassi-cafe');
    expect(foodOnly.features.every((f) => f.properties.category === 'food')).toBe(true);
    const lassi = foodOnly.features.find((f) => f.properties.id === 'plc-lassi-cafe');
    expect(lassi?.properties.selected).toBe(true);
  });

  it('builds start point marker GeoJSON when outdoor coordinates exist', () => {
    const gate = routeNodes.find((n) => n.id === 'node-main-gate');
    const fc = buildStartPointGeoJson(gate);
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].properties.label).toContain('SJEC Main Gate');
  });

  it('round-trips Explore URL query state cleanly', () => {
    const input = {
      categories: ['food', 'shop'] as Array<'food' | 'shop'>,
      placeId: 'plc-lassi-cafe',
      startNodeId: 'node-main-gate',
      camera: { lng: 74.8986, lat: 12.9102, zoom: 17.5 },
    };
    const qs = serializeExploreUrl(input);
    const parsed = parseExploreUrl(qs);
    expect(parsed.categories).toEqual(['food', 'shop']);
    expect(parsed.placeId).toBe('plc-lassi-cafe');
    expect(parsed.startNodeId).toBe('node-main-gate');
    expect(parsed.camera).toEqual({ lng: 74.8986, lat: 12.9102, zoom: 17.5 });
  });

  it('builds 2D greenery lawns, roads, courts & Josarena polygons from 3D scene JSON', () => {
    const scene = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'public/data/sjec-campus-3d-scene.json'), 'utf8')
    );
    const { areasFc, roadsFc, marksFc } = buildCampusSceneGeoJson(scene);
    expect(areasFc.features.some((f) => f.properties.kind === 'campus_lawn')).toBe(true);
    expect(areasFc.features.some((f) => f.properties.kind === 'amphitheatre')).toBe(true);
    expect(areasFc.features.some((f) => f.properties.kind === 'football_pitch')).toBe(true);
    expect(roadsFc.features.length).toBeGreaterThan(20);
    expect(marksFc.features.length).toBeGreaterThan(5);
  });
});
