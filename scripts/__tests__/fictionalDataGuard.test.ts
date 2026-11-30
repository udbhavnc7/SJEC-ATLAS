import { findFictionalTrueMarkers, findLayoutFixtureMarkers } from '../lib/fictionalDataGuard';
import { describe, expect, it } from 'vitest';

describe('fictional production-data marker', () => {
  it('detects a positive marker in TS, JSON or YAML-shaped data', () => {
    expect(findFictionalTrueMarkers('const item = { fictional: true };')).toEqual([1]);
    expect(findFictionalTrueMarkers('\n"fictional": true,\n')).toEqual([2]);
  });

  it('allows absent and explicitly false markers', () => {
    expect(findFictionalTrueMarkers('name: Example\nfictional: false\n')).toEqual([]);
    expect(findFictionalTrueMarkers('fictional: true-ish\n')).toEqual([]);
  });

  it('identifies the WO-06-only test fixture in a bundle scan', () => {
    expect(findLayoutFixtureMarkers('id: fx-admin-main-entrance')).toEqual(['fx-admin-main-entrance']);
    expect(findLayoutFixtureMarkers('normal campus content')).toEqual([]);
  });
});
