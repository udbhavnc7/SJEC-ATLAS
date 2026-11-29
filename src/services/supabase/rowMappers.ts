import type {
  Building,
  CampusPlace,
  DataOrigin,
  Department,
  Floor,
  GuidedTour,
  LngLat,
  MenuCategory,
  MenuItem,
  PlaceContact,
  PlaceHoursEntry,
  Room,
  RouteEdge,
  RouteNode,
  SearchAlias,
  StaffMember,
  SvgPoint,
  VerificationMeta,
  VerificationStatus,
} from '../../types/atlas';

/**
 * Explicit snake_case → canonical camelCase mapping. Keeping this in one file
 * means the database can evolve without leaking column names into UI code.
 */
export interface VerificationRow {
  verification_status?: string | null;
  data_origin?: string | null;
  source?: string | null;
  verified_by?: string | null;
  verified_at?: string | null;
  updated_at?: string | null;
  notes?: string | null;
}

export interface BuildingRow extends VerificationRow {
  id: string;
  name: string;
  abbreviation: string;
  description?: string | null;
  center_lng: number;
  center_lat: number;
  footprint_polygon?: LngLat[] | null;
  entrance_node_ids?: string[] | null;
  accessible_entrance_node_ids?: string[] | null;
  floor_ids?: string[] | null;
  image_url?: string | null;
  has_indoor_map?: boolean | null;
}

export interface FloorRow extends VerificationRow {
  id: string;
  building_id: string;
  label: string;
  short_label: string;
  level_order: number;
  svg_asset_path?: string | null;
  svg_view_box?: { width: number; height: number } | null;
}

export interface RoomRow extends VerificationRow {
  id: string;
  building_id: string;
  floor_id: string;
  room_number?: string | null;
  name: string;
  type: string;
  description?: string | null;
  svg_element_id?: string | null;
  svg_center?: SvgPoint | null;
  entrance_node_id?: string | null;
  place_id?: string | null;
}

export interface PlaceRow extends VerificationRow {
  id: string;
  name: string;
  category: string;
  short_description?: string | null;
  long_description?: string | null;
  building_id?: string | null;
  floor_id?: string | null;
  room_id?: string | null;
  landmark_note?: string | null;
  coordinates_lng?: number | null;
  coordinates_lat?: number | null;
  route_node_id?: string | null;
  image_urls?: string[] | null;
  hours?: PlaceHoursEntry[] | null;
  hours_confirmed?: boolean | null;
  temporary_closure_note?: string | null;
  has_menu?: boolean | null;
  department_id?: string | null;
  popular?: boolean | null;
}

export interface PlaceContactRow {
  id: string;
  place_id: string;
  type: string;
  value: string;
  display_label: string;
  approved_for_public: boolean;
}

export interface MenuCategoryRow {
  id: string;
  place_id: string;
  name: string;
  sort_order: number;
}

export interface MenuItemRow extends VerificationRow {
  id: string;
  category_id: string;
  place_id: string;
  name: string;
  description?: string | null;
  price?: number | string | null;
  currency?: string | null;
  image_url?: string | null;
  availability: string;
}

export interface DepartmentRow extends VerificationRow {
  id: string;
  official_name: string;
  abbreviation: string;
  description?: string | null;
  place_id: string;
  building_id?: string | null;
  floor_id?: string | null;
  room_id?: string | null;
  official_email?: string | null;
  official_phone?: string | null;
  hod_staff_id?: string | null;
  office_hours_note?: string | null;
}

export interface StaffRow extends VerificationRow {
  id: string;
  name: string;
  designation: string;
  department_id: string;
  official_email?: string | null;
  approved_work_phone?: string | null;
  office_building_id?: string | null;
  office_floor_id?: string | null;
  office_room_id?: string | null;
  office_location_note?: string | null;
  office_hours_note?: string | null;
  specializations?: string[] | null;
  photo_url?: string | null;
  visibility_status: string;
}

export interface RouteNodeRow extends VerificationRow {
  id: string;
  type: string;
  label: string;
  environment: string;
  building_id?: string | null;
  floor_id?: string | null;
  coordinates_lng?: number | null;
  coordinates_lat?: number | null;
  svg_x?: number | null;
  svg_y?: number | null;
  qr_checkpoint_code?: string | null;
  landmark_photo_url?: string | null;
}

export interface RouteEdgeRow extends VerificationRow {
  id: string;
  from_node_id: string;
  to_node_id: string;
  distance_meters: number | string;
  connection_type: string;
  bidirectional: boolean;
  step_free?: boolean | null;
  covered?: boolean | null;
  is_available: boolean;
  closure_reason?: string | null;
}

export interface SearchAliasRow {
  id: string;
  entity_type: string;
  entity_id: string;
  aliases?: string[] | null;
  need_tags?: string[] | null;
}

export interface GuidedTourRow extends VerificationRow {
  id: string;
  title: string;
  subtitle: string;
  estimated_minutes?: number | null;
}

export interface GuidedTourStopRow {
  tour_id: string;
  stop_order: number;
  place_id: string;
  highlight_note: string;
  image_url?: string | null;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

function optionalNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

export function mapVerification(row: VerificationRow): VerificationMeta {
  return {
    status: (row.verification_status ?? 'unverified') as VerificationStatus,
    origin: (row.data_origin ?? 'campus_survey') as DataOrigin,
    source: row.source ?? 'pending campus survey',
    verifiedBy: optionalString(row.verified_by),
    verifiedAt: optionalString(row.verified_at),
    updatedAt: row.updated_at ?? '',
    notes: optionalString(row.notes),
  };
}

export function mapBuildingRow(row: BuildingRow): Building {
  return {
    id: row.id,
    name: row.name,
    abbreviation: row.abbreviation,
    description: optionalString(row.description),
    center: { lng: Number(row.center_lng), lat: Number(row.center_lat) },
    footprintPolygon: row.footprint_polygon ?? undefined,
    entranceNodeIds: stringArray(row.entrance_node_ids),
    accessibleEntranceNodeIds: stringArray(row.accessible_entrance_node_ids),
    floorIds: stringArray(row.floor_ids),
    imageUrl: optionalString(row.image_url),
    hasIndoorMap: row.has_indoor_map === true,
    verification: mapVerification(row),
  };
}

export function mapFloorRow(row: FloorRow): Floor {
  return {
    id: row.id,
    buildingId: row.building_id,
    label: row.label,
    shortLabel: row.short_label,
    levelOrder: Number(row.level_order),
    svgAssetPath: optionalString(row.svg_asset_path),
    svgViewBox: row.svg_view_box ?? undefined,
    verification: mapVerification(row),
  };
}

export function mapRoomRow(row: RoomRow): Room {
  return {
    id: row.id,
    buildingId: row.building_id,
    floorId: row.floor_id,
    roomNumber: optionalString(row.room_number),
    name: row.name,
    type: row.type as Room['type'],
    description: optionalString(row.description),
    svgElementId: optionalString(row.svg_element_id),
    svgCenter: row.svg_center ?? undefined,
    entranceNodeId: optionalString(row.entrance_node_id),
    placeId: optionalString(row.place_id),
    verification: mapVerification(row),
  };
}

export function mapPlaceRow(row: PlaceRow, contacts: PlaceContact[] = []): CampusPlace {
  const coordinates =
    row.coordinates_lng !== null &&
    row.coordinates_lng !== undefined &&
    row.coordinates_lat !== null &&
    row.coordinates_lat !== undefined
      ? { lng: Number(row.coordinates_lng), lat: Number(row.coordinates_lat) }
      : undefined;

  return {
    id: row.id,
    name: row.name,
    category: row.category as CampusPlace['category'],
    shortDescription: optionalString(row.short_description),
    longDescription: optionalString(row.long_description),
    buildingId: optionalString(row.building_id),
    floorId: optionalString(row.floor_id),
    roomId: optionalString(row.room_id),
    landmarkNote: optionalString(row.landmark_note),
    coordinates,
    routeNodeId: optionalString(row.route_node_id),
    imageUrls: stringArray(row.image_urls),
    contacts,
    hours: row.hours ?? undefined,
    hoursConfirmed: row.hours_confirmed === true,
    temporaryClosureNote: optionalString(row.temporary_closure_note),
    hasMenu: row.has_menu === true,
    departmentId: optionalString(row.department_id),
    popular: row.popular === true,
    verification: mapVerification(row),
  };
}

export function mapPlaceContactRow(row: PlaceContactRow): PlaceContact {
  return {
    id: row.id,
    type: row.type as PlaceContact['type'],
    value: row.value,
    displayLabel: row.display_label,
    approvedForPublic: row.approved_for_public === true,
  };
}

export function mapMenuCategoryRow(row: MenuCategoryRow): MenuCategory {
  return {
    id: row.id,
    placeId: row.place_id,
    name: row.name,
    sortOrder: Number(row.sort_order),
  };
}

export function mapMenuItemRow(row: MenuItemRow): MenuItem {
  return {
    id: row.id,
    categoryId: row.category_id,
    placeId: row.place_id,
    name: row.name,
    description: optionalString(row.description),
    price: row.price === null || row.price === undefined ? null : Number(row.price),
    currency: 'INR',
    imageUrl: optionalString(row.image_url),
    availability: row.availability as MenuItem['availability'],
    updatedAt: row.updated_at ?? '',
    verification: mapVerification(row),
  };
}

export function mapDepartmentRow(row: DepartmentRow): Department {
  return {
    id: row.id,
    officialName: row.official_name,
    abbreviation: row.abbreviation,
    description: optionalString(row.description),
    placeId: row.place_id,
    buildingId: optionalString(row.building_id),
    floorId: optionalString(row.floor_id),
    roomId: optionalString(row.room_id),
    officialEmail: optionalString(row.official_email),
    officialPhone: optionalString(row.official_phone),
    hodStaffId: optionalString(row.hod_staff_id),
    officeHoursNote: optionalString(row.office_hours_note),
    verification: mapVerification(row),
  };
}

export function mapStaffRow(row: StaffRow): StaffMember {
  return {
    id: row.id,
    name: row.name,
    designation: row.designation,
    departmentId: row.department_id,
    officialEmail: optionalString(row.official_email),
    approvedWorkPhone: optionalString(row.approved_work_phone),
    officeBuildingId: optionalString(row.office_building_id),
    officeFloorId: optionalString(row.office_floor_id),
    officeRoomId: optionalString(row.office_room_id),
    officeLocationNote: optionalString(row.office_location_note),
    officeHoursNote: optionalString(row.office_hours_note),
    specializations: stringArray(row.specializations),
    photoUrl: optionalString(row.photo_url),
    visibilityStatus: row.visibility_status as StaffMember['visibilityStatus'],
    verification: mapVerification(row),
  };
}

export function mapRouteNodeRow(row: RouteNodeRow): RouteNode {
  const hasCoordinates =
    row.coordinates_lng !== null &&
    row.coordinates_lng !== undefined &&
    row.coordinates_lat !== null &&
    row.coordinates_lat !== undefined;
  const hasSvgPoint = row.svg_x !== null && row.svg_x !== undefined && row.svg_y !== null && row.svg_y !== undefined;

  return {
    id: row.id,
    type: row.type as RouteNode['type'],
    label: row.label,
    environment: row.environment as RouteNode['environment'],
    buildingId: optionalString(row.building_id),
    floorId: optionalString(row.floor_id),
    coordinates: hasCoordinates
      ? { lng: Number(row.coordinates_lng), lat: Number(row.coordinates_lat) }
      : undefined,
    svgPoint: hasSvgPoint ? { x: Number(row.svg_x), y: Number(row.svg_y) } : undefined,
    qrCheckpointCode: optionalString(row.qr_checkpoint_code),
    landmarkPhotoUrl: optionalString(row.landmark_photo_url),
    verification: mapVerification(row),
  };
}

export function mapRouteEdgeRow(row: RouteEdgeRow): RouteEdge {
  return {
    id: row.id,
    fromNodeId: row.from_node_id,
    toNodeId: row.to_node_id,
    distanceMeters: Number(row.distance_meters),
    connectionType: row.connection_type as RouteEdge['connectionType'],
    bidirectional: row.bidirectional === true,
    stepFree: row.step_free === null || row.step_free === undefined ? undefined : row.step_free === true,
    covered: row.covered === null || row.covered === undefined ? undefined : row.covered === true,
    isAvailable: row.is_available === true,
    closureReason: optionalString(row.closure_reason),
    verification: mapVerification(row),
  };
}

export function mapSearchAliasRow(row: SearchAliasRow): SearchAlias {
  return {
    id: row.id,
    entityType: row.entity_type as SearchAlias['entityType'],
    entityId: row.entity_id,
    aliases: stringArray(row.aliases),
    needTags: stringArray(row.need_tags),
  };
}

export function mapGuidedTourRow(row: GuidedTourRow, stops: GuidedTour['stops']): GuidedTour {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    estimatedMinutes: optionalNumber(row.estimated_minutes),
    stops,
    verification: mapVerification(row),
  };
}

export function mapTourStopRow(row: GuidedTourStopRow): GuidedTour['stops'][number] {
  return {
    order: Number(row.stop_order),
    placeId: row.place_id,
    highlightNote: row.highlight_note,
    imageUrl: optionalString(row.image_url),
  };
}
