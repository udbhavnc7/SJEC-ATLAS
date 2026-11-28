import fs from 'fs';
import path from 'path';
import {
  buildings,
  departments,
  floors,
  menuCategories,
  menuItems,
  places,
  rooms,
  routeEdges,
  routeNodes,
  staff,
} from '../src/data';
import type { VerificationMeta } from '../src/types/atlas';

const errors: string[] = [];

const bldIds = new Set(buildings.map((b) => b.id));
const flrIds = new Set(floors.map((f) => f.id));
const rmIds = new Set(rooms.map((r) => r.id));
const plcIds = new Set(places.map((p) => p.id));
const deptIds = new Set(departments.map((d) => d.id));
const mcatIds = new Set(menuCategories.map((c) => c.id));
const nodeIds = new Set(routeNodes.map((n) => n.id));

// Referential integrity checks
for (const f of floors) {
  if (!bldIds.has(f.buildingId)) errors.push(`Floor ${f.id} references missing building ${f.buildingId}`);
  if (f.svgAssetPath) {
    const abs = path.resolve(process.cwd(), 'public', f.svgAssetPath.replace(/^\//, ''));
    if (!fs.existsSync(abs)) {
      errors.push(`Floor ${f.id} references missing SVG file: ${f.svgAssetPath}`);
    }
  }
}

for (const r of rooms) {
  if (!bldIds.has(r.buildingId)) errors.push(`Room ${r.id} missing building ${r.buildingId}`);
  if (!flrIds.has(r.floorId)) errors.push(`Room ${r.id} missing floor ${r.floorId}`);
  if (r.entranceNodeId && !nodeIds.has(r.entranceNodeId)) {
    errors.push(`Room ${r.id} missing route node ${r.entranceNodeId}`);
  }
  const floor = floors.find((f) => f.id === r.floorId);
  if (r.svgElementId && floor?.svgAssetPath) {
    const abs = path.resolve(process.cwd(), 'public', floor.svgAssetPath.replace(/^\//, ''));
    if (fs.existsSync(abs)) {
      const svgContent = fs.readFileSync(abs, 'utf-8');
      if (!svgContent.includes(r.svgElementId)) {
        errors.push(`Room ${r.id} svgElementId "${r.svgElementId}" not found inside ${floor.svgAssetPath}`);
      }
    }
  }
}

for (const p of places) {
  if (p.buildingId && !bldIds.has(p.buildingId)) errors.push(`Place ${p.id} missing building ${p.buildingId}`);
  if (p.floorId && !flrIds.has(p.floorId)) errors.push(`Place ${p.id} missing floor ${p.floorId}`);
  if (p.roomId && !rmIds.has(p.roomId)) errors.push(`Place ${p.id} missing room ${p.roomId}`);
  if (p.routeNodeId && !nodeIds.has(p.routeNodeId)) errors.push(`Place ${p.id} missing route node ${p.routeNodeId}`);
}

for (const d of departments) {
  if (!plcIds.has(d.placeId)) errors.push(`Department ${d.id} missing canonical place ${d.placeId}`);
}

for (const s of staff) {
  if (!deptIds.has(s.departmentId)) errors.push(`Staff ${s.id} missing department ${s.departmentId}`);
}

for (const item of menuItems) {
  if (!mcatIds.has(item.categoryId)) errors.push(`MenuItem ${item.id} missing category ${item.categoryId}`);
  if (!plcIds.has(item.placeId)) errors.push(`MenuItem ${item.id} missing place ${item.placeId}`);
}

for (const e of routeEdges) {
  if (!nodeIds.has(e.fromNodeId)) errors.push(`Edge ${e.id} missing fromNode ${e.fromNodeId}`);
  if (!nodeIds.has(e.toNodeId)) errors.push(`Edge ${e.id} missing toNode ${e.toNodeId}`);
}

function summarize(label: string, items: Array<{ verification: VerificationMeta }>) {
  const verified = items.filter((i) => i.verification.status === 'verified').length;
  const needsReview = items.filter((i) => i.verification.status === 'needs_review').length;
  const unverified = items.filter((i) => i.verification.status === 'unverified').length;
  console.log(`  ${label.padEnd(18)} total=${items.length} | verified=${verified} | needs_review=${needsReview} | unverified=${unverified}`);
}

console.log('\n=== SJEC ATLAS CAMPUS VERIFICATION COVERAGE ===');
summarize('Buildings', buildings);
summarize('Floors', floors);
summarize('Rooms', rooms);
summarize('Places', places);
summarize('Menu Items', menuItems);
summarize('Departments', departments);
summarize('Staff', staff);
summarize('Route Nodes', routeNodes);
summarize('Route Edges', routeEdges);

if (errors.length > 0) {
  console.error('\nDATA VALIDATION FAILED:');
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log('\nAll referential integrity and SVG binding checks PASSED.');
