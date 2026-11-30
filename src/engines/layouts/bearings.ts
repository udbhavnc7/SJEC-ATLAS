import type { BuildingLayout, LayoutEdge } from './types';

export function normalizeBearing(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/** Plan-up is 0°, clockwise; x grows east and y grows south in plan space. */
export function bearingFromCoordinates(
  from: readonly [number, number],
  to: readonly [number, number]
): number | null {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  if (Math.hypot(dx, dy) < 1e-9) return null;
  return normalizeBearing((Math.atan2(dx, -dy) * 180) / Math.PI);
}

export interface NarrativeTurn {
  kind: 'walk' | 'left' | 'right' | 'slight_left' | 'slight_right' | 'around';
  edgeId?: string;
}

/** Derives a local bearing frame from explicit turn words only. */
export function bearingsFromNarrative(turns: NarrativeTurn[]): number[] {
  let heading = 0;
  const bearings: number[] = [];
  for (const turn of turns) {
    switch (turn.kind) {
      case 'left':
        heading -= 90;
        break;
      case 'right':
        heading += 90;
        break;
      case 'slight_left':
        heading -= 45;
        break;
      case 'slight_right':
        heading += 45;
        break;
      case 'around':
        heading += 180;
        break;
      case 'walk':
        break;
    }
    bearings.push(normalizeBearing(heading));
  }
  return bearings;
}

export interface DerivedBearing {
  edgeId: string;
  bearingDeg: number;
  source: 'plan' | 'derived_from_narrative';
}

export function derivePlanBearings(layout: BuildingLayout): DerivedBearing[] {
  const nodeById = new Map(layout.nodes.map((node) => [node.id, node]));
  const derived: DerivedBearing[] = [];
  for (const edge of layout.edges) {
    if (edge.bearing_deg !== null) continue;
    const from = nodeById.get(edge.from)?.xy_m;
    const to = nodeById.get(edge.to)?.xy_m;
    if (!from || !to) continue;
    const bearingDeg = bearingFromCoordinates(from, to);
    if (bearingDeg !== null) derived.push({ edgeId: edge.id, bearingDeg, source: 'plan' });
  }
  return derived;
}

export function bearingForEdge(edge: LayoutEdge, layout: BuildingLayout): DerivedBearing | null {
  if (edge.bearing_deg !== null) {
    return {
      edgeId: edge.id,
      bearingDeg: normalizeBearing(edge.bearing_deg),
      source: edge.bearing_source ?? 'plan',
    };
  }
  return derivePlanBearings(layout).find((bearing) => bearing.edgeId === edge.id) ?? null;
}
