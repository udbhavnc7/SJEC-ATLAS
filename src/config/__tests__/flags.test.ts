import {
  clearFeatureFlagOverrides,
  FEATURE_FLAG_STORAGE_KEY,
  getFeatureFlags,
  isFeatureEnabled,
  resolveFeatureFlags,
  setFeatureFlagOverride,
} from '../flags';
import { beforeEach, describe, expect, it } from 'vitest';

describe('feature flag resolution', () => {
  beforeEach(() => localStorage.clear());

  it('defaults to the migrated v2 interface and applies build, storage, then query overrides', () => {
    expect(resolveFeatureFlags().ui_v2).toBe(true);
    expect(resolveFeatureFlags({ environment: 'ui_v2,scene3d' })).toMatchObject({
      ui_v2: true,
      scene3d: true,
      voice: false,
    });
    expect(resolveFeatureFlags({
      environment: 'ui_v2,scene3d',
      stored: '{"ui_v2":false}',
      search: '?flags=ui_v2,-scene3d',
    })).toMatchObject({ ui_v2: true, scene3d: false });
  });

  it('ignores unknown names and malformed storage without enabling flags', () => {
    expect(resolveFeatureFlags({ environment: 'unknown,voice', stored: '{broken' })).toMatchObject({
      ui_v2: true,
      voice: true,
      walk_mode: false,
    });
    expect(resolveFeatureFlags({ search: '?flags=unknown,!rain_routes' }).rain_routes).toBe(false);
  });

  it('supports the namespaced localStorage QA override and clearing it', () => {
    setFeatureFlagOverride('walk_mode', true);
    expect(localStorage.getItem(FEATURE_FLAG_STORAGE_KEY)).toBe('{"walk_mode":true}');
    expect(getFeatureFlags('').walk_mode).toBe(true);
    expect(isFeatureEnabled('walk_mode', '?flags=-walk_mode')).toBe(false);
    clearFeatureFlagOverrides();
    expect(localStorage.getItem(FEATURE_FLAG_STORAGE_KEY)).toBeNull();
    expect(getFeatureFlags('').walk_mode).toBe(false);
  });
});
