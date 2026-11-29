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
} from '../data';
import type {
  Building,
  CampusPlace,
  Department,
  Floor,
  GuidedTour,
  MenuCategory,
  MenuItem,
  Room,
  RouteEdge,
  RouteNode,
  SearchAlias,
  StaffMember,
} from '../types/atlas';
import { SupabaseGateway, type SupabaseLikeClient } from './supabase/supabaseGateway';
import { SupabaseDataRepository } from './supabaseDataRepository';

export interface DataRepository {
  getBuildings(): Promise<Building[]>;
  getBuildingById(id: string): Promise<Building | undefined>;
  getFloorsByBuilding(buildingId: string): Promise<Floor[]>;
  getAllFloors(): Promise<Floor[]>;
  getRoomsByFloor(floorId: string): Promise<Room[]>;
  getAllRooms(): Promise<Room[]>;
  getPlaces(): Promise<CampusPlace[]>;
  getPlaceById(id: string): Promise<CampusPlace | undefined>;
  getMenuByPlaceId(placeId: string): Promise<{ categories: MenuCategory[]; items: MenuItem[] }>;
  getDepartments(): Promise<Department[]>;
  getDepartmentById(id: string): Promise<Department | undefined>;
  getStaffByDepartment(departmentId: string): Promise<StaffMember[]>;
  getAllPublicStaff(): Promise<StaffMember[]>;
  getStaffById(id: string): Promise<StaffMember | undefined>;
  getRouteGraph(): Promise<{ nodes: RouteNode[]; edges: RouteEdge[] }>;
  getSearchAliases(): Promise<SearchAlias[]>;
  getTours(): Promise<GuidedTour[]>;
}

export class LocalDataRepository implements DataRepository {
  async getBuildings() { return buildings.filter((b) => b.id !== 'bld-depot'); }
  async getBuildingById(id: string) { return id === 'bld-depot' ? undefined : buildings.find((b) => b.id === id); }
  async getFloorsByBuilding(buildingId: string) {
    if (buildingId === 'bld-depot') return [];
    return floors.filter((f) => f.buildingId === buildingId).sort((a, b) => a.levelOrder - b.levelOrder);
  }
  async getAllFloors() { return floors.filter((f) => f.buildingId !== 'bld-depot'); }
  async getRoomsByFloor(floorId: string) { return rooms.filter((r) => r.floorId === floorId && r.buildingId !== 'bld-depot'); }
  async getAllRooms() { return rooms.filter((r) => r.buildingId !== 'bld-depot'); }
  async getPlaces() { return places; }
  async getPlaceById(id: string) { return places.find((p) => p.id === id); }
  async getMenuByPlaceId(placeId: string) {
    return {
      categories: menuCategories.filter((c) => c.placeId === placeId).sort((a, b) => a.sortOrder - b.sortOrder),
      items: menuItems.filter((i) => i.placeId === placeId),
    };
  }
  async getDepartments() { return departments; }
  async getDepartmentById(id: string) { return departments.find((d) => d.id === id); }
  async getStaffByDepartment(departmentId: string) {
    return staff.filter((s) => s.departmentId === departmentId && s.visibilityStatus === 'public');
  }
  async getAllPublicStaff() { return staff.filter((s) => s.visibilityStatus === 'public'); }
  async getStaffById(id: string) {
    return staff.find((s) => s.id === id && s.visibilityStatus === 'public');
  }
  async getRouteGraph() {
    const nodes = routeNodes.filter((n) => n.buildingId !== 'bld-depot');
    const nodeIds = new Set(nodes.map((n) => n.id));
    return { nodes, edges: routeEdges.filter((e) => nodeIds.has(e.fromNodeId) && nodeIds.has(e.toNodeId)) };
  }
  async getSearchAliases() { return searchAliases; }
  async getTours() { return guidedTours; }
}

/**
 * ---------------------------------------------------------------------------
 * Data-source switch (Phase 6B)
 * ---------------------------------------------------------------------------
 * `VITE_DATA_SOURCE=local` (default) uses the bundled canonical data.
 * `VITE_DATA_SOURCE=supabase` uses `SupabaseDataRepository` with an automatic
 * fallback to the local bundle when the network/RLS is unavailable.
 *
 * To keep the main bundle free of `@supabase/supabase-js`, the app registers a
 * client factory once at bootstrap:
 *
 *   import { createClient } from '@supabase/supabase-js';
 *   registerSupabaseClientFactory(createClient);
 *
 * Until a factory is registered, Supabase mode logs a warning and serves local
 * data — it never crashes.
 */
export type SupabaseClientFactory = (url: string, anonKey: string) => SupabaseLikeClient;

let supabaseClientFactory: SupabaseClientFactory | null = null;

export function registerSupabaseClientFactory(
  factory: SupabaseClientFactory | null
): void {
  supabaseClientFactory = factory;
}

export interface DataServiceOptions {
  dataSource?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  clientFactory?: SupabaseClientFactory | null;
}

export function createDataRepository(options: DataServiceOptions = {}): DataRepository {
  const dataSource = options.dataSource ?? import.meta.env.VITE_DATA_SOURCE ?? 'local';
  const supabaseUrl = options.supabaseUrl ?? import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = options.supabaseAnonKey ?? import.meta.env.VITE_SUPABASE_ANON_KEY;
  const clientFactory = options.clientFactory ?? supabaseClientFactory;

  if (dataSource === 'supabase') {
    if (supabaseUrl && supabaseAnonKey && clientFactory) {
      try {
        return new SupabaseDataRepository(
          new SupabaseGateway(clientFactory(supabaseUrl, supabaseAnonKey)),
          new LocalDataRepository()
        );
      } catch (error) {
        console.warn(
          'SJEC ATLAS: failed to create the Supabase repository; using local data.',
          error
        );
      }
    } else {
      console.warn(
        'SJEC ATLAS: VITE_DATA_SOURCE=supabase requires VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY and registerSupabaseClientFactory(). Using local data.'
      );
    }
  }

  return new LocalDataRepository();
}

/**
 * Default singleton used by every screen. Created after the factory
 * declarations above so `VITE_DATA_SOURCE=supabase` can take effect.
 */
export const dataService: DataRepository = createDataRepository();
