import type { Room } from '../../types/atlas';

export type FloorElementKind =
  | 'corridor'
  | 'room'
  | 'stairs'
  | 'elevator'
  | 'restroom'
  | 'entrance';

export interface FloorShape3D {
  id: string;
  kind: FloorElementKind;
  roomId?: string;
  roomType?: Room['type'];
  label: string;
  xMeters: number;
  zMeters: number;
  widthMeters: number;
  depthMeters: number;
  areaSqMeters: number;
  areaSharePct: number;
}

export interface ParsedFloorLayout3D {
  viewBoxWidth: number;
  viewBoxHeight: number;
  widthMeters: number;
  depthMeters: number;
  totalMappedRoomSqM: number;
  shapes: FloorShape3D[];
}

const PX_PER_METER = 10; // From docs/04_SVG_FLOOR_PLAN_AUTHORING_GUIDE.md: 10px = 1m

function extractAttr(tag: string, attr: string): string | undefined {
  const re = new RegExp(`${attr}\\s*=\\s*["']([^"']+)["']`, 'i');
  return re.exec(tag)?.[1];
}

function extractNum(tag: string, attr: string, fallback = 0): number {
  const raw = extractAttr(tag, attr);
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Pure TypeScript parser converting SJEC SVG floor plan `<rect>` elements into
 * metric 3D floor-cutaway blocks + footprint area (`m²`) & space share (`%`).
 */
export function parseFloorSvgTo3D(
  svgText: string,
  roomsOnFloor: Room[]
): ParsedFloorLayout3D {
  const vbMatch = /viewBox\s*=\s*["']\s*0\s+0\s+([0-9.]+)\s+([0-9.]+)\s*["']/i.exec(svgText);
  const viewBoxWidth = vbMatch ? Number(vbMatch[1]) : 800;
  const viewBoxHeight = vbMatch ? Number(vbMatch[2]) : 500;
  const widthMeters = viewBoxWidth / PX_PER_METER;
  const depthMeters = viewBoxHeight / PX_PER_METER;

  const roomMap = new Map(roomsOnFloor.map((r) => [r.id, r]));
  const rawShapes: Omit<FloorShape3D, 'areaSharePct'>[] = [];

  // Match <g id="layer-..."> blocks and extract <rect .../> elements inside them
  const layerRegex = /<g\b[^>]*id\s*=\s*["'](layer-[^"']+)["'][^>]*>([\s\S]*?)<\/g>/gi;
  let layerMatch: RegExpExecArray | null;
  while ((layerMatch = layerRegex.exec(svgText)) !== null) {
    const layerId = layerMatch[1];
    const body = layerMatch[2];
    if (layerId === 'layer-shell' || layerId === 'layer-labels') continue;

    const rectRegex = /<rect\b([^>]*?)\/?>/gi;
    let rectMatch: RegExpExecArray | null;
    while ((rectMatch = rectRegex.exec(body)) !== null) {
      const attrs = rectMatch[1];
      const id = extractAttr(attrs, 'id') ?? `shape-${rawShapes.length}`;
      const x = extractNum(attrs, 'x');
      const y = extractNum(attrs, 'y');
      const w = extractNum(attrs, 'width');
      const h = extractNum(attrs, 'height');
      if (w <= 0 || h <= 0) continue;

      const wM = +(w / PX_PER_METER).toFixed(1);
      const dM = +(h / PX_PER_METER).toFixed(1);
      // Center around (0, 0) in meters
      const xMeters = +((x + w / 2 - viewBoxWidth / 2) / PX_PER_METER).toFixed(2);
      const zMeters = +((y + h / 2 - viewBoxHeight / 2) / PX_PER_METER).toFixed(2);
      const areaSqMeters = +(wM * dM).toFixed(1);

      const dataRoomId = extractAttr(attrs, 'data-room-id');
      const connType = extractAttr(attrs, 'data-connector-type');
      const facType = extractAttr(attrs, 'data-facility-type');

      let kind: FloorElementKind = 'corridor';
      let label = 'Corridor';
      let roomType: Room['type'] | undefined;

      const rm = dataRoomId ? roomMap.get(dataRoomId) : undefined;
      const resolvedLabel = rm ? (rm.roomNumber ? `${rm.roomNumber} · ${rm.name}` : rm.name) : undefined;

      if (connType === 'stairs') {
        kind = 'stairs';
        label = resolvedLabel ?? 'Stairs';
      } else if (connType === 'elevator') {
        kind = 'elevator';
        label = resolvedLabel ?? 'Lift';
      } else if (facType === 'restroom') {
        kind = 'restroom';
        roomType = rm?.type ?? 'restroom';
        label = resolvedLabel ?? 'Restrooms';
      } else if (facType === 'entrance') {
        kind = 'entrance';
        label = resolvedLabel ?? 'Entrance';
      } else if (layerId === 'layer-rooms' || dataRoomId) {
        kind = 'room';
        roomType = rm?.type ?? (extractAttr(attrs, 'data-room-type') as Room['type'] | undefined);
        label = resolvedLabel ?? id;
      }

      rawShapes.push({
        id,
        kind,
        roomId: dataRoomId,
        roomType,
        label,
        xMeters,
        zMeters,
        widthMeters: wM,
        depthMeters: dM,
        areaSqMeters,
      });
    }
  }

  const totalMappedRoomSqM = +rawShapes
    .filter((s) => s.kind !== 'corridor' && s.kind !== 'entrance')
    .reduce((sum, s) => sum + s.areaSqMeters, 0)
    .toFixed(1);

  const shapes: FloorShape3D[] = rawShapes.map((s) => ({
    ...s,
    areaSharePct:
      totalMappedRoomSqM > 0 && s.kind !== 'corridor' && s.kind !== 'entrance'
        ? Math.round((s.areaSqMeters / totalMappedRoomSqM) * 100)
        : 0,
  }));

  return {
    viewBoxWidth,
    viewBoxHeight,
    widthMeters,
    depthMeters,
    totalMappedRoomSqM,
    shapes,
  };
}
