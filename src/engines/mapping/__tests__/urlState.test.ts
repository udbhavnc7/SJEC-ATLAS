import { describe, expect, it } from 'vitest';
import {
  parseBuildingUrl,
  parseExploreUrl,
  parseNavigationUrl,
  parseStartNode,
  parseTourUrl,
  serializeBuildingUrl,
  serializeExploreUrl,
  serializeNavigationUrl,
  serializeTourUrl,
} from '../urlState';

describe('Phase 1/4/6 — shareable URL state', () => {
  it('round-trips explore state', () => {
    const state = {
      categories: ['food', 'shop'] as const,
      placeId: 'plc-lassi-cafe',
      buildingId: 'bld-ab3',
      startNodeId: 'node-main-gate',
      camera: { lng: 74.899, lat: 12.91, zoom: 17.5 },
    };
    const qs = serializeExploreUrl({ ...state, categories: [...state.categories] });
    const parsed = parseExploreUrl(qs);
    expect(parsed.categories).toEqual(['food', 'shop']);
    expect(parsed.placeId).toBe('plc-lassi-cafe');
    expect(parsed.buildingId).toBe('bld-ab3');
    expect(parsed.startNodeId).toBe('node-main-gate');
    expect(parsed.camera).toEqual({ lng: 74.899, lat: 12.91, zoom: 17.5 });
  });

  it('drops invalid categories and cameras', () => {
    const parsed = parseExploreUrl('?cat=food,not-a-category&cam=1,2');
    expect(parsed.categories).toEqual(['food']);
    expect(parsed.camera).toBeUndefined();
  });

  it('parses and serializes building deep links', () => {
    const state = parseBuildingUrl('/building/bld-ab3', '?floor=flr-ab3-5&room=rm-ab3-3502');
    expect(state).toEqual({ buildingId: 'bld-ab3', floorId: 'flr-ab3-5', roomId: 'rm-ab3-3502' });
    expect(serializeBuildingUrl(state!)).toBe('/building/bld-ab3?floor=flr-ab3-5&room=rm-ab3-3502');
    expect(parseBuildingUrl('/explore', '?floor=x')).toBeNull();
  });

  it('parses and serializes navigation deep links', () => {
    const state = parseNavigationUrl('?from=node-main-gate&to=node-ab3-rm-3502&mode=avoid_stairs');
    expect(state).toEqual({
      fromNodeId: 'node-main-gate',
      toNodeId: 'node-ab3-rm-3502',
      mode: 'avoid_stairs',
    });
    expect(serializeNavigationUrl(state)).toBe(
      '/navigate?from=node-main-gate&to=node-ab3-rm-3502&mode=avoid_stairs'
    );
  });

  it('ignores unknown preference modes', () => {
    const state = parseNavigationUrl('?from=a&to=b&mode=teleport');
    expect(state.mode).toBeUndefined();
  });

  it('parses and serializes tour deep links', () => {
    expect(parseTourUrl('/tour/tour-first-day')).toEqual({ tourId: 'tour-first-day' });
    expect(parseTourUrl('/explore')).toBeNull();
    expect(serializeTourUrl('tour first/day')).toBe('/tour/tour%20first%2Fday');
  });

  it('extracts a QR checkpoint start node', () => {
    expect(parseStartNode('?startNode=node-ab3-main-ent')).toBe('node-ab3-main-ent');
    expect(parseStartNode('?foo=bar')).toBeUndefined();
  });
});
