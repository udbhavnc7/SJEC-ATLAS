import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { buildings } from '../../src/data/buildings';
import { places } from '../../src/data/places';
import { routeNodes } from '../../src/data/routeGraph';
import type { BuildingLayout } from '../../src/engines/layouts/types';
import { validateBuildingLayout, type LayoutValidationOptions } from '../../src/engines/layouts/validate';

export const campusLayoutValidationOptions: LayoutValidationOptions = {
  canonicalBuildingIds: buildings.map((building) => building.id),
  canonicalPlaceIds: places.map((place) => place.id),
  outdoorNodeIds: routeNodes.filter((node) => node.environment === 'outdoor').map((node) => node.id),
};

export function readLayoutFile(path: string, options: LayoutValidationOptions = {}) {
  const raw = readFileSync(path, 'utf8');
  const parsed: unknown = parse(raw, { uniqueKeys: true });
  return { raw, ...validateBuildingLayout(parsed, { ...campusLayoutValidationOptions, ...options }) };
}

export function assertLayout(layout: BuildingLayout | undefined, valid: boolean): asserts layout is BuildingLayout {
  if (valid && !layout) throw new Error('Layout could not be parsed.');
}
