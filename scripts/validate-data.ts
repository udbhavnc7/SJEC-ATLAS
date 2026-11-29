import fs from 'fs';
import path from 'path';
import type { z } from 'zod';
import {
  buildings,
  departments,
  floors,
  guidedTours,
  menuCategories,
  menuItems,
  places,
  rooms,
  routeEdges,
  routeNodes,
  searchAliases,
  staff,
} from '../src/data';
import type { VerificationMeta } from '../src/types/atlas';
import {
  BuildingSchema,
  CampusPlaceSchema,
  DepartmentSchema,
  FloorSchema,
  GuidedTourSchema,
  MenuCategorySchema,
  MenuItemSchema,
  RoomSchema,
  RouteEdgeSchema,
  RouteNodeSchema,
  SearchAliasSchema,
  StaffMemberSchema,
} from '../src/types/schemas';
import { validateTour } from '../src/engines/tours/tourProgress';

const errors: string[] = [];

function validateSchemaCollection<T extends { id: string }>(
  label: string,
  items: T[],
  schema: z.ZodType<T>
) {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) {
      errors.push(`${label} duplicate ID: ${item.id}`);
    }
    seen.add(item.id);
    const parsed = schema.safeParse(item);
    if (!parsed.success) {
      errors.push(`${label} ${item.id} schema error: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
    }
    if (
      'verification' in item &&
      item.verification &&
      typeof item.verification === 'object' &&
      'origin' in item.verification &&
      'status' in item.verification &&
      item.verification.origin === 'sample_placeholder' &&
      item.verification.status === 'verified'
    ) {
      errors.push(`${label} ${item.id} cannot have origin="sample_placeholder" with status="verified"`);
    }
  }
}

// 1. Zod schema + duplicate ID + truthfulness checks
validateSchemaCollection('Building', buildings, BuildingSchema);
validateSchemaCollection('Floor', floors, FloorSchema);
validateSchemaCollection('Room', rooms, RoomSchema);
validateSchemaCollection('Place', places, CampusPlaceSchema);
validateSchemaCollection('MenuCategory', menuCategories, MenuCategorySchema);
validateSchemaCollection('MenuItem', menuItems, MenuItemSchema);
validateSchemaCollection('Department', departments, DepartmentSchema);
validateSchemaCollection('Staff', staff, StaffMemberSchema);
validateSchemaCollection('RouteNode', routeNodes, RouteNodeSchema);
validateSchemaCollection('RouteEdge', routeEdges, RouteEdgeSchema);
validateSchemaCollection('SearchAlias', searchAliases, SearchAliasSchema);
validateSchemaCollection('GuidedTour', guidedTours, GuidedTourSchema);

const bldIds = new Set(buildings.map((b) => b.id));
const flrIds = new Set(floors.map((f) => f.id));
const rmIds = new Set(rooms.map((r) => r.id));
const plcIds = new Set(places.map((p) => p.id));
const deptIds = new Set(departments.map((d) => d.id));
const mcatIds = new Set(menuCategories.map((c) => c.id));
const nodeIds = new Set(routeNodes.map((n) => n.id));
const staffIds = new Set(staff.map((s) => s.id));

// 2. Referential integrity & SVG binding checks
for (const b of buildings) {
  for (const flrId of b.floorIds) {
    if (!flrIds.has(flrId)) errors.push(`Building ${b.id} references missing floor ${flrId}`);
  }
  for (const entId of b.entranceNodeIds) {
    if (!nodeIds.has(entId)) errors.push(`Building ${b.id} references missing entrance node ${entId}`);
  }
}

for (const f of floors) {
  if (!bldIds.has(f.buildingId)) errors.push(`Floor ${f.id} references missing building ${f.buildingId}`);
  if (f.svgAssetPath) {
    const abs = path.resolve(process.cwd(), 'public', f.svgAssetPath.replace(/^\//, ''));
    if (!fs.existsSync(abs)) {
      errors.push(`Floor ${f.id} references missing SVG file: ${f.svgAssetPath}`);
    } else {
      const svgContent = fs.readFileSync(abs, 'utf-8');
      if (!svgContent.includes('layer-rooms')) {
        errors.push(`Floor ${f.id} SVG ${f.svgAssetPath} missing required group id="layer-rooms"`);
      }
    }
  }
}

for (const r of rooms) {
  if (!bldIds.has(r.buildingId)) errors.push(`Room ${r.id} missing building ${r.buildingId}`);
  if (!flrIds.has(r.floorId)) errors.push(`Room ${r.id} missing floor ${r.floorId}`);
  if (r.entranceNodeId && !nodeIds.has(r.entranceNodeId)) {
    errors.push(`Room ${r.id} missing route node ${r.entranceNodeId}`);
  }
  if (r.placeId && !plcIds.has(r.placeId)) {
    errors.push(`Room ${r.id} missing place ${r.placeId}`);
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
  if (p.departmentId && !deptIds.has(p.departmentId)) errors.push(`Place ${p.id} missing department ${p.departmentId}`);
  for (const c of p.contacts) {
    if (!c.approvedForPublic && p.verification.status === 'verified') {
      errors.push(`Place ${p.id} contains unapproved contact ${c.id} on a verified record`);
    }
  }
}

for (const d of departments) {
  if (!plcIds.has(d.placeId)) errors.push(`Department ${d.id} missing canonical place ${d.placeId}`);
  if (d.hodStaffId && !staffIds.has(d.hodStaffId)) errors.push(`Department ${d.id} missing HOD staff ${d.hodStaffId}`);
}

for (const s of staff) {
  if (!deptIds.has(s.departmentId)) errors.push(`Staff ${s.id} missing department ${s.departmentId}`);
  if (s.officeBuildingId && !bldIds.has(s.officeBuildingId)) errors.push(`Staff ${s.id} missing building ${s.officeBuildingId}`);
  if (s.officeFloorId && !flrIds.has(s.officeFloorId)) errors.push(`Staff ${s.id} missing floor ${s.officeFloorId}`);
  if (s.officeRoomId && !rmIds.has(s.officeRoomId)) errors.push(`Staff ${s.id} missing room ${s.officeRoomId}`);
}

for (const item of menuItems) {
  if (!mcatIds.has(item.categoryId)) errors.push(`MenuItem ${item.id} missing category ${item.categoryId}`);
  if (!plcIds.has(item.placeId)) errors.push(`MenuItem ${item.id} missing place ${item.placeId}`);
}

for (const e of routeEdges) {
  if (!nodeIds.has(e.fromNodeId)) errors.push(`Edge ${e.id} missing fromNode ${e.fromNodeId}`);
  if (!nodeIds.has(e.toNodeId)) errors.push(`Edge ${e.id} missing toNode ${e.toNodeId}`);
}

for (const t of guidedTours) {
  for (const stop of t.stops) {
    if (!plcIds.has(stop.placeId)) errors.push(`GuidedTour ${t.id} stop missing place ${stop.placeId}`);
  }
  for (const problem of validateTour(t, plcIds)) {
    errors.push(`GuidedTour ${t.id}: ${problem}`);
  }
}

// QR checkpoint code uniqueness
const seenCheckpointCodes = new Set<string>();
for (const n of routeNodes) {
  if (!n.qrCheckpointCode) continue;
  if (seenCheckpointCodes.has(n.qrCheckpointCode)) {
    errors.push(`RouteNode ${n.id} reuses qrCheckpointCode "${n.qrCheckpointCode}"`);
  }
  seenCheckpointCodes.add(n.qrCheckpointCode);
}

function summarize(label: string, items: Array<{ verification: VerificationMeta }>) {
  const total = items.length;
  const verified = items.filter((i) => i.verification.status === 'verified').length;
  const needsReview = items.filter((i) => i.verification.status === 'needs_review').length;
  const unverified = items.filter((i) => i.verification.status === 'unverified').length;
  const pct = total > 0 ? Math.round((verified / total) * 100) : 0;
  console.log(
    `  ${label.padEnd(18)} total=${String(total).padEnd(3)} | verified=${verified} (${pct}%) | needs_review=${needsReview} | unverified=${unverified}`
  );
}

const pricedMenuCount = menuItems.filter((m) => m.price !== null).length;
const pricePct = menuItems.length > 0 ? Math.round((pricedMenuCount / menuItems.length) * 100) : 0;

console.log('\n=== SJEC ATLAS CAMPUS VERIFICATION COVERAGE ===');
summarize('Buildings', buildings);
summarize('Floors', floors);
summarize('Rooms', rooms);
summarize('Places', places);
summarize('Menu Items', menuItems);
console.log(`  ${'Menu Prices'.padEnd(18)} total=${String(menuItems.length).padEnd(3)} | confirmed=${pricedMenuCount} (${pricePct}%)`);
summarize('Departments', departments);
summarize('Staff', staff);
summarize('Route Nodes', routeNodes);
summarize('Route Edges', routeEdges);

if (errors.length > 0) {
  console.error('\nDATA VALIDATION FAILED:');
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log('\nAll Zod schema, referential integrity, privacy, and SVG binding checks PASSED.');
