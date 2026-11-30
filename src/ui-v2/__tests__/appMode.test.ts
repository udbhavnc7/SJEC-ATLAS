import { describe, expect, it } from 'vitest';
import { appModeFromUrl, appModeReducer, type AppMode } from '../appMode';

describe('UI V2 app modes', () => {
  it('maps existing deep links to their corresponding UI mode without changing URL data', () => {
    expect(appModeFromUrl('/', '?directions=1&routeFrom=node-main-gate&routeTo=node-ab3-rm-3502')).toEqual({
      type: 'routePreview',
      fromNodeId: 'node-main-gate',
      toNodeId: 'node-ab3-rm-3502',
    });
    expect(appModeFromUrl('/place/plc-lab-3502', '?source=qr')).toEqual({ type: 'placeSelected', placeId: 'plc-lab-3502' });
    expect(appModeFromUrl('/building/bld-ab-3', '?floor=floor-5&room=room-3502')).toEqual({
      type: 'buildingView',
      buildingId: 'bld-ab-3',
      floorId: 'floor-5',
    });
    expect(appModeFromUrl('/search', '?q=3502')).toEqual({ type: 'searchResults', query: '3502' });
    expect(appModeFromUrl('/directory', '')).toEqual({ type: 'directory' });
  });

  it('allows only legal route and walk transitions', () => {
    const explore: AppMode = { type: 'explore' };
    const preview = appModeReducer(explore, { type: 'previewRoute', toNodeId: 'node-ab3-rm-3502' });
    expect(preview).toEqual({ type: 'routePreview', toNodeId: 'node-ab3-rm-3502', fromNodeId: undefined });
    expect(appModeReducer(preview, { type: 'startNavigation', routeId: 'route-3502' })).toEqual({
      type: 'navigating', routeId: 'route-3502',
    });
    expect(appModeReducer(explore, { type: 'startNavigation', routeId: 'route-3502' })).toBe(explore);
  });

  it('returns from location confirmation to the suspended mode and reaches arrival safely', () => {
    const navigating: AppMode = { type: 'navigating', routeId: 'route-3502' };
    const confirming = appModeReducer(navigating, { type: 'requestLocationConfirmation' });
    expect(confirming.type).toBe('locationConfirm');
    expect(appModeReducer(confirming, { type: 'confirmLocation', confirmed: true })).toEqual(navigating);
    expect(appModeReducer(navigating, { type: 'arrive' })).toEqual({ type: 'arrived', routeId: 'route-3502' });
    expect(appModeReducer({ type: 'searchResults' }, { type: 'arrive' })).toEqual({ type: 'searchResults' });
  });
});
