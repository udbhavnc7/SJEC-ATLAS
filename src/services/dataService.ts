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
  async getBuildings() { return buildings; }
  async getBuildingById(id: string) { return buildings.find((b) => b.id === id); }
  async getFloorsByBuilding(buildingId: string) {
    return floors.filter((f) => f.buildingId === buildingId).sort((a, b) => a.levelOrder - b.levelOrder);
  }
  async getAllFloors() { return floors; }
  async getRoomsByFloor(floorId: string) { return rooms.filter((r) => r.floorId === floorId); }
  async getAllRooms() { return rooms; }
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
  async getRouteGraph() { return { nodes: routeNodes, edges: routeEdges }; }
  async getSearchAliases() { return searchAliases; }
  async getTours() { return guidedTours; }
}

export const dataService: DataRepository = new LocalDataRepository();
