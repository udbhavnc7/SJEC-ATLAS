import type { DataRepository } from './dataService';
import type {
  Building,
  CampusPlace,
  Department,
  Floor,
  GuidedTour,
  MenuCategory,
  MenuItem,
  PlaceContact,
  Room,
  RouteEdge,
  RouteNode,
  SearchAlias,
  StaffMember,
} from '../types/atlas';
import { SupabaseGateway } from './supabase/supabaseGateway';
import {
  type BuildingRow,
  type DepartmentRow,
  type FloorRow,
  type GuidedTourRow,
  type GuidedTourStopRow,
  type MenuCategoryRow,
  type MenuItemRow,
  type PlaceContactRow,
  type PlaceRow,
  type RoomRow,
  type RouteEdgeRow,
  type RouteNodeRow,
  type SearchAliasRow,
  type StaffRow,
  mapBuildingRow,
  mapDepartmentRow,
  mapFloorRow,
  mapGuidedTourRow,
  mapMenuCategoryRow,
  mapMenuItemRow,
  mapPlaceContactRow,
  mapPlaceRow,
  mapRoomRow,
  mapRouteEdgeRow,
  mapRouteNodeRow,
  mapSearchAliasRow,
  mapStaffRow,
  mapTourStopRow,
} from './supabase/rowMappers';

export interface SupabaseRepositoryOptions {
  /** In-memory read cache TTL. Defaults to 5 minutes. */
  cacheTtlMs?: number;
  /** After a backend failure, route reads locally for this long. */
  circuitBreakerMs?: number;
  now?: () => number;
  onFallback?: (operation: string, error: unknown) => void;
}

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_CIRCUIT_BREAKER_MS = 30 * 1000;

/**
 * Read-only Supabase implementation of the canonical `DataRepository`.
 *
 * - Uses the same interface as `LocalDataRepository`, so no UI component knows
 *   which source is active.
 * - Falls back to the local bundle on any network/RLS error (offline support).
 * - Caches successful reads briefly to avoid duplicate PostgREST calls.
 * - Applies public-visibility filters in code as a second line of defence on
 *   top of database RLS.
 */
export class SupabaseDataRepository implements DataRepository {
  private readonly gateway: SupabaseGateway;
  private readonly fallback: DataRepository;
  private readonly cacheTtlMs: number;
  private readonly circuitBreakerMs: number;
  private readonly now: () => number;
  private readonly onFallback?: (operation: string, error: unknown) => void;
  private readonly cache = new Map<string, CacheEntry>();
  private fallbackUntil = 0;

  constructor(
    gateway: SupabaseGateway,
    fallback: DataRepository,
    options: SupabaseRepositoryOptions = {}
  ) {
    this.gateway = gateway;
    this.fallback = fallback;
    this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
    this.circuitBreakerMs = options.circuitBreakerMs ?? DEFAULT_CIRCUIT_BREAKER_MS;
    this.now = options.now ?? (() => Date.now());
    this.onFallback = options.onFallback;
  }

  invalidate(): void {
    this.cache.clear();
    this.fallbackUntil = 0;
  }

  async getBuildings(): Promise<Building[]> {
    const records = await this.withFallback(
      'buildings',
      () => this.cached('buildings', async () => {
        const rows = await this.gateway.selectOrdered<BuildingRow>('buildings', 'name');
        return rows.map(mapBuildingRow);
      }),
      () => this.fallback.getBuildings()
    );
    return records.filter((building) => building.id !== 'bld-depot');
  }

  async getBuildingById(id: string): Promise<Building | undefined> {
    return (await this.getBuildings()).find((building) => building.id === id);
  }

  async getFloorsByBuilding(buildingId: string): Promise<Floor[]> {
    const floors = await this.getAllFloors();
    return floors
      .filter((floor) => floor.buildingId === buildingId)
      .sort((a, b) => a.levelOrder - b.levelOrder);
  }

  async getAllFloors(): Promise<Floor[]> {
    return this.withFallback(
      'floors',
      () => this.cached('floors', async () => {
        const rows = await this.gateway.selectAll<FloorRow>('floors');
        return rows.map(mapFloorRow);
      }),
      () => this.fallback.getAllFloors()
    );
  }

  async getRoomsByFloor(floorId: string): Promise<Room[]> {
    const rooms = await this.getAllRooms();
    return rooms.filter((room) => room.floorId === floorId);
  }

  async getAllRooms(): Promise<Room[]> {
    return this.withFallback(
      'rooms',
      () => this.cached('rooms', async () => {
        const rows = await this.gateway.selectAll<RoomRow>('rooms');
        return rows.map(mapRoomRow);
      }),
      () => this.fallback.getAllRooms()
    );
  }

  async getPlaces(): Promise<CampusPlace[]> {
    return this.withFallback(
      'places',
      () => this.cached('places', async () => {
        const [placeRows, contactRows] = await Promise.all([
          this.gateway.selectOrdered<PlaceRow>('places', 'name'),
          this.gateway.selectAll<PlaceContactRow>('place_contacts'),
        ]);

        const contactsByPlace = new Map<string, PlaceContact[]>();
        for (const row of contactRows) {
          if (row.approved_for_public !== true) continue;
          const list = contactsByPlace.get(row.place_id) ?? [];
          list.push(mapPlaceContactRow(row));
          contactsByPlace.set(row.place_id, list);
        }

        return placeRows.map((row) => mapPlaceRow(row, contactsByPlace.get(row.id) ?? []));
      }),
      () => this.fallback.getPlaces()
    );
  }

  async getPlaceById(id: string): Promise<CampusPlace | undefined> {
    return (await this.getPlaces()).find((place) => place.id === id);
  }

  async getMenuByPlaceId(placeId: string): Promise<{ categories: MenuCategory[]; items: MenuItem[] }> {
    return this.withFallback(
      `menu:${placeId}`,
      () => this.cached(`menu:${placeId}`, async () => {
        const [categoryRows, itemRows] = await Promise.all([
          this.gateway.selectWhere<MenuCategoryRow>('menu_categories', 'place_id', placeId),
          this.gateway.selectWhere<MenuItemRow>('menu_items', 'place_id', placeId),
        ]);

        return {
          categories: categoryRows
            .map(mapMenuCategoryRow)
            .sort((a, b) => a.sortOrder - b.sortOrder),
          items: itemRows.map(mapMenuItemRow),
        };
      }),
      () => this.fallback.getMenuByPlaceId(placeId)
    );
  }

  async getDepartments(): Promise<Department[]> {
    return this.withFallback(
      'departments',
      () => this.cached('departments', async () => {
        const rows = await this.gateway.selectOrdered<DepartmentRow>('departments', 'official_name');
        return rows.map(mapDepartmentRow);
      }),
      () => this.fallback.getDepartments()
    );
  }

  async getDepartmentById(id: string): Promise<Department | undefined> {
    return (await this.getDepartments()).find((department) => department.id === id);
  }

  async getStaffByDepartment(departmentId: string): Promise<StaffMember[]> {
    return this.withFallback(
      `staff:dept:${departmentId}`,
      () => this.cached(`staff:dept:${departmentId}`, async () => {
        const rows = await this.gateway.selectWhere<StaffRow>('staff', 'department_id', departmentId);
        return rows
          .filter((row) => row.visibility_status === 'public')
          .map(mapStaffRow);
      }),
      () => this.fallback.getStaffByDepartment(departmentId)
    );
  }

  async getAllPublicStaff(): Promise<StaffMember[]> {
    return this.withFallback(
      'staff:public',
      () => this.cached('staff:public', async () => {
        const rows = await this.gateway.selectWhere<StaffRow>('staff', 'visibility_status', 'public');
        return rows.map(mapStaffRow);
      }),
      () => this.fallback.getAllPublicStaff()
    );
  }

  async getStaffById(id: string): Promise<StaffMember | undefined> {
    return this.withFallback(
      `staff:${id}`,
      () => this.cached(`staff:${id}`, async () => {
        const rows = await this.gateway.selectWhere<StaffRow>('staff', 'id', id);
        const row = rows.find((candidate) => candidate.visibility_status === 'public');
        return row ? mapStaffRow(row) : undefined;
      }),
      () => this.fallback.getStaffById(id)
    );
  }

  async getRouteGraph(): Promise<{ nodes: RouteNode[]; edges: RouteEdge[] }> {
    return this.withFallback(
      'routeGraph',
      () => this.cached('routeGraph', async () => {
        const [nodeRows, edgeRows] = await Promise.all([
          this.gateway.selectAll<RouteNodeRow>('route_nodes'),
          this.gateway.selectAll<RouteEdgeRow>('route_edges'),
        ]);
        return {
          nodes: nodeRows.map(mapRouteNodeRow),
          edges: edgeRows.map(mapRouteEdgeRow),
        };
      }),
      () => this.fallback.getRouteGraph()
    );
  }

  async getSearchAliases(): Promise<SearchAlias[]> {
    return this.withFallback(
      'searchAliases',
      () => this.cached('searchAliases', async () => {
        const rows = await this.gateway.selectAll<SearchAliasRow>('search_aliases');
        return rows.map(mapSearchAliasRow);
      }),
      () => this.fallback.getSearchAliases()
    );
  }

  async getTours(): Promise<GuidedTour[]> {
    return this.withFallback(
      'tours',
      () => this.cached('tours', async () => {
        const [tourRows, stopRows] = await Promise.all([
          this.gateway.selectOrdered<GuidedTourRow>('guided_tours', 'title'),
          this.gateway.selectAll<GuidedTourStopRow>('guided_tour_stops'),
        ]);

        return tourRows.map((tourRow) => {
          const stops = stopRows
            .filter((stop) => stop.tour_id === tourRow.id)
            .sort((a, b) => Number(a.stop_order) - Number(b.stop_order))
            .map(mapTourStopRow);
          return mapGuidedTourRow(tourRow, stops);
        });
      }),
      () => this.fallback.getTours()
    );
  }

  private async cached<T>(key: string, loader: () => Promise<T>): Promise<T> {
    const now = this.now();
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > now) return hit.value as T;

    const value = await loader();
    this.cache.set(key, { value, expiresAt: now + this.cacheTtlMs });
    return value;
  }

  private async withFallback<T>(
    operation: string,
    remote: () => Promise<T>,
    local: () => Promise<T>
  ): Promise<T> {
    if (this.now() < this.fallbackUntil) {
      return local();
    }

    try {
      return await remote();
    } catch (error) {
      this.fallbackUntil = this.now() + this.circuitBreakerMs;
      this.onFallback?.(operation, error);
      return local();
    }
  }
}
