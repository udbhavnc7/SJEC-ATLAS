import { describe, expect, it } from 'vitest';
import {
  buildings,
  floors,
  rooms,
  places,
  departments,
  staff,
  menuCategories,
  menuItems,
  routeNodes,
  routeEdges,
  searchAliases,
  guidedTours,
} from '../../data';

function checkNoDuplicateIds<T extends { id: string }>(label: string, items: T[]) {
  it(`${label}: zero duplicate IDs`, () => {
    const ids = items.map(i => i.id);
    const dups = ids.filter((id, idx) => ids.indexOf(id) !== idx);
    expect(dups).toEqual([]);
  });
}

function checkHasVerification<T extends { verification: { status: string; origin: string; source: string; updatedAt: string } }>(
  label: string, items: T[]
) {
  it(`${label}: every record has valid VerificationMeta`, () => {
    for (const item of items) {
      expect(item.verification).toBeDefined();
      expect(typeof item.verification.status).toBe('string');
      expect(typeof item.verification.origin).toBe('string');
      expect(typeof item.verification.source).toBe('string');
      expect(typeof item.verification.updatedAt).toBe('string');
    }
  });
}

describe('SJEC ATLAS Data Integrity', () => {
  const bldIds = new Set(buildings.map(b => b.id));
  const flrIds = new Set(floors.map(f => f.id));
  const rmIds = new Set(rooms.map(r => r.id));
  const plcIds = new Set(places.map(p => p.id));
  const deptIds = new Set(departments.map(d => d.id));
  const mcatIds = new Set(menuCategories.map(c => c.id));
  const nodeIds = new Set(routeNodes.map(n => n.id));

  // Zero duplicate IDs
  checkNoDuplicateIds('Buildings', buildings);
  checkNoDuplicateIds('Floors', floors);
  checkNoDuplicateIds('Rooms', rooms);
  checkNoDuplicateIds('Places', places);
  checkNoDuplicateIds('Departments', departments);
  checkNoDuplicateIds('Staff', staff);
  checkNoDuplicateIds('Menu Categories', menuCategories);
  checkNoDuplicateIds('Menu Items', menuItems);
  checkNoDuplicateIds('Route Nodes', routeNodes);
  checkNoDuplicateIds('Route Edges', routeEdges);
  checkNoDuplicateIds('Search Aliases', searchAliases);
  checkNoDuplicateIds('Guided Tours', guidedTours);

  // VerificationMeta on all relevant entities
  checkHasVerification('Buildings', buildings);
  checkHasVerification('Floors', floors);
  checkHasVerification('Rooms', rooms);
  checkHasVerification('Places', places);
  checkHasVerification('Departments', departments);
  checkHasVerification('Staff', staff);
  checkHasVerification('Menu Items', menuItems);
  checkHasVerification('Route Nodes', routeNodes);
  checkHasVerification('Route Edges', routeEdges);

  // Referential integrity
  it('Floor.buildingId references existing building', () => {
    for (const f of floors) {
      expect(bldIds.has(f.buildingId)).toBe(true);
    }
  });

  it('Room.buildingId and Room.floorId reference existing entities', () => {
    for (const r of rooms) {
      expect(bldIds.has(r.buildingId)).toBe(true);
      expect(flrIds.has(r.floorId)).toBe(true);
    }
  });

  it('Place.buildingId, floorId, roomId reference existing entities', () => {
    for (const p of places) {
      if (p.buildingId) expect(bldIds.has(p.buildingId)).toBe(true);
      if (p.floorId) expect(flrIds.has(p.floorId)).toBe(true);
      if (p.roomId) expect(rmIds.has(p.roomId)).toBe(true);
    }
  });

  it('Place.routeNodeId references existing route node', () => {
    for (const p of places) {
      if (p.routeNodeId) expect(nodeIds.has(p.routeNodeId)).toBe(true);
    }
  });

  it('Department.placeId references existing place', () => {
    for (const d of departments) {
      expect(plcIds.has(d.placeId)).toBe(true);
    }
  });

  it('Staff.departmentId references existing department', () => {
    for (const s of staff) {
      expect(deptIds.has(s.departmentId)).toBe(true);
    }
  });

  it('MenuItem.categoryId and placeId reference existing entities', () => {
    for (const item of menuItems) {
      expect(mcatIds.has(item.categoryId)).toBe(true);
      expect(plcIds.has(item.placeId)).toBe(true);
    }
  });

  it('RouteEdge node references exist', () => {
    for (const e of routeEdges) {
      expect(nodeIds.has(e.fromNodeId)).toBe(true);
      expect(nodeIds.has(e.toNodeId)).toBe(true);
    }
  });

  it('GuidedTour stops reference existing places', () => {
    for (const tour of guidedTours) {
      for (const stop of tour.stops) {
        expect(plcIds.has(stop.placeId)).toBe(true);
      }
    }
  });

  it('No staff record has unapproved personal contact fields', () => {
    for (const s of staff) {
      // Staff should not have any field that looks like a personal mobile
      expect(s).not.toHaveProperty('personalMobile');
      expect(s).not.toHaveProperty('homeAddress');
      expect(s).not.toHaveProperty('personalPhone');
    }
  });

  it('SearchAlias entityIds reference existing entities', () => {
    for (const a of searchAliases) {
      switch (a.entityType) {
        case 'place': expect(plcIds.has(a.entityId)).toBe(true); break;
        case 'building': expect(bldIds.has(a.entityId)).toBe(true); break;
        case 'room': expect(rmIds.has(a.entityId)).toBe(true); break;
        case 'department': expect(deptIds.has(a.entityId)).toBe(true); break;
        case 'staff': /* staff alias would need staffIds */ break;
      }
    }
  });
});
