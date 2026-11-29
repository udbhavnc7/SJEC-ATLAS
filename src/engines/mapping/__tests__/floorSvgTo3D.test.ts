import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { rooms } from '../../../data/rooms';
import { parseFloorSvgTo3D } from '../floorSvgTo3D';

describe('floorSvgTo3D parser', () => {
  it('extracts rooms, corridors, stairs, lift, restrooms and proportional area from AB-III Floor 5 SVG', () => {
    const svg = fs.readFileSync(path.resolve(process.cwd(), 'public/floors/ab3/floor-5.svg'), 'utf-8');
    const floorRooms = rooms.filter((r) => r.floorId === 'flr-ab3-5');
    const layout = parseFloorSvgTo3D(svg, floorRooms);

    expect(layout.widthMeters).toBe(64.5);
    expect(layout.depthMeters).toBe(47.2);

    const lab = layout.shapes.find((s) => s.roomId === 'rm-ab3-3502');
    expect(lab).toBeDefined();
    expect(lab?.kind).toBe('room');
    expect(lab?.areaSqMeters).toBeCloseTo(210.1, 0);
    expect(lab?.areaSharePct).toBeGreaterThan(10);
    expect(lab?.label).toContain('3502');

    expect(layout.shapes.some((s) => s.kind === 'stairs')).toBe(true);
    expect(layout.shapes.some((s) => s.kind === 'elevator')).toBe(true);
    expect(layout.shapes.some((s) => s.kind === 'restroom')).toBe(true);
    expect(layout.shapes.some((s) => s.kind === 'corridor')).toBe(true);
  });

  it('extracts Prerana Hall and entrance from AB-III Ground SVG', () => {
    const svg = fs.readFileSync(path.resolve(process.cwd(), 'public/floors/ab3/ground.svg'), 'utf-8');
    const floorRooms = rooms.filter((r) => r.floorId === 'flr-ab3-0');
    const layout = parseFloorSvgTo3D(svg, floorRooms);

    const hall = layout.shapes.find((s) => s.roomId === 'rm-ab3-prerana');
    expect(hall).toBeDefined();
    expect(hall?.label).toBe('Prerana Hall');
    expect(layout.shapes.some((s) => s.kind === 'entrance')).toBe(true);
  });
});
