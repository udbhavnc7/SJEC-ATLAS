export type VerificationStatus =
  | 'verified'
  | 'needs_review'
  | 'unverified'
  | 'temporarily_unavailable';

export type DataOrigin =
  | 'official_sjec'
  | 'campus_survey'
  | 'shop_confirmed'
  | 'sample_placeholder';

export interface VerificationMeta {
  status: VerificationStatus;
  origin: DataOrigin;
  source: string;
  verifiedBy?: string;
  verifiedAt?: string;
  updatedAt: string;
  notes?: string;
}

export interface LngLat {
  lng: number;
  lat: number;
}

export interface SvgPoint {
  x: number;
  y: number;
}

export type PlaceCategory =
  | 'food'
  | 'shop'
  | 'department'
  | 'lab'
  | 'classroom'
  | 'hall'
  | 'facility'
  | 'sports'
  | 'admin';

export interface Building {
  id: string;
  name: string;
  abbreviation: string;
  description?: string;
  center: LngLat;
  footprintPolygon?: LngLat[];
  entranceNodeIds: string[];
  accessibleEntranceNodeIds?: string[];
  floorIds: string[];
  /** Physical above-ground storey count; mapped levels may also include a ground or mezzanine plan. */
  storeyCount?: number;
  imageUrl?: string;
  hasIndoorMap: boolean;
  verification: VerificationMeta;
}

export interface Floor {
  id: string;
  buildingId: string;
  label: string;
  shortLabel: string;
  levelOrder: number;
  svgAssetPath?: string;
  svgViewBox?: { width: number; height: number };
  verification: VerificationMeta;
}

export type RoomType =
  | 'classroom'
  | 'lab'
  | 'office'
  | 'auditorium'
  | 'seminar_hall'
  | 'restroom'
  | 'stairs'
  | 'elevator'
  | 'ramp'
  | 'utility';

export interface Room {
  id: string;
  buildingId: string;
  floorId: string;
  roomNumber?: string;
  name: string;
  type: RoomType;
  description?: string;
  svgElementId?: string;
  svgCenter?: SvgPoint;
  entranceNodeId?: string;
  placeId?: string;
  verification: VerificationMeta;
}

export interface PlaceContact {
  id: string;
  type: 'phone' | 'whatsapp' | 'email' | 'website';
  value: string;
  displayLabel: string;
  approvedForPublic: boolean;
}

export interface PlaceHoursEntry {
  day: 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
  openTime?: string;
  closeTime?: string;
  isClosed?: boolean;
  note?: string;
}

export interface CampusPlace {
  id: string;
  name: string;
  category: PlaceCategory;
  shortDescription?: string;
  longDescription?: string;
  buildingId?: string;
  floorId?: string;
  roomId?: string;
  landmarkNote?: string;
  coordinates?: LngLat;
  routeNodeId?: string;
  imageUrls?: string[];
  contacts: PlaceContact[];
  hours?: PlaceHoursEntry[];
  hoursConfirmed: boolean;
  temporaryClosureNote?: string;
  hasMenu?: boolean;
  departmentId?: string;
  popular?: boolean;
  localization?: PlaceLocalization;
  verification: VerificationMeta;
}

export type PlaceLocale = 'en' | 'hi' | 'kn' | 'ml' | 'tcy' | 'kok';
export type PlaceCaseSlot = 'gen' | 'dat' | 'loc';

export interface LocalizedPlaceName {
  text: string;
  script: string;
  transliteration?: string;
  pronunciation?: string;
}

export interface PlaceLocalization {
  names?: Partial<Record<PlaceLocale, LocalizedPlaceName>>;
  aliases?: Partial<Record<PlaceLocale, string[]>>;
  inflections?: Partial<Record<PlaceLocale, Partial<Record<PlaceCaseSlot, string>>>>;
  reviewStatus?: Partial<Record<PlaceLocale, 'draft' | 'native_reviewed'>>;
}

export interface MenuCategory {
  id: string;
  placeId: string;
  name: string;
  sortOrder: number;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  placeId: string;
  name: string;
  description?: string;
  price: number | null;
  currency: 'INR';
  imageUrl?: string;
  availability: 'available' | 'out_of_stock' | 'seasonal' | 'unconfirmed';
  updatedAt: string;
  verification: VerificationMeta;
}

export interface Department {
  id: string;
  officialName: string;
  abbreviation: string;
  description?: string;
  placeId: string;
  buildingId?: string;
  floorId?: string;
  roomId?: string;
  officialEmail?: string;
  officialPhone?: string;
  hodStaffId?: string;
  officeHoursNote?: string;
  verification: VerificationMeta;
}

export interface StaffMember {
  id: string;
  name: string;
  designation: string;
  departmentId: string;
  officialEmail?: string;
  approvedWorkPhone?: string;
  officeBuildingId?: string;
  officeFloorId?: string;
  officeRoomId?: string;
  officeLocationNote?: string;
  officeHoursNote?: string;
  specializations?: string[];
  photoUrl?: string;
  visibilityStatus: 'public' | 'department_only' | 'hidden';
  verification: VerificationMeta;
}

export type RouteNodeType =
  | 'campus_gate'
  | 'outdoor_junction'
  | 'building_entrance'
  | 'indoor_junction'
  | 'room_door'
  | 'stairs_landing'
  | 'elevator_landing'
  | 'ramp_node'
  | 'destination';

export interface RouteNode {
  id: string;
  type: RouteNodeType;
  label: string;
  environment: 'outdoor' | 'indoor';
  buildingId?: string;
  floorId?: string;
  coordinates?: LngLat;
  svgPoint?: SvgPoint;
  qrCheckpointCode?: string;
  landmarkPhotoUrl?: string;
  /** Explicit plan/map heading, clockwise from north. */
  facingBearingDeg?: number;
  floorOrder?: number;
  floorLabel?: string;
  buildingName?: string;
  placeLocalization?: PlaceLocalization;
  arrivalView?: { opening: 'ahead' | 'left' | 'right'; what: 'corridor' | 'hall' | 'door' | 'open_area' };
  landmarks?: Array<{ id: string; side: 'left' | 'right' | 'ahead' | 'behind'; kind: string; description: string }>;
  placeName?: string;
  placeSide?: 'left' | 'right' | 'ahead';
  verification: VerificationMeta;
}

export type EdgeConnectionType =
  | 'outdoor_path'
  | 'corridor'
  | 'stairs'
  | 'elevator'
  | 'ramp'
  | 'doorway';

export type RouteInstructionKey =
  | 'admin_enter_upper_staircase'
  | 'admin_steps_into_opening'
  | 'admin_follow_corridor_to_sanjosh'
  | 'ab2_kalam_entrance_ahead'
  | 'ab1_descend_to_fr_fred'
  | 'ab1_follow_corridor_to_fr_fred';

export interface RouteEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  distanceMeters: number;
  connectionType: EdgeConnectionType;
  bidirectional: boolean;
  stepFree?: boolean;
  covered?: boolean;
  isAvailable: boolean;
  closureReason?: string;
  instructionKey?: RouteInstructionKey;
  /** Source heading in the fromNodeId -> toNodeId direction, clockwise from north. */
  bearingDeg?: number;
  dimensionQuality?: 'measured' | 'stepped' | 'plan_scaled' | 'unknown';
  vertical?: {
    floors: number;
    flights?: number;
    exitBearingDeg?: number;
    landingTurn?: 'none' | 'left' | 'right' | 'u_turn';
    toFloorLabel?: string;
  };
  crossesRoad?: boolean;
  landmarks?: Array<{ id: string; side: 'left' | 'right' | 'ahead' | 'behind'; kind: string; description: string }>;
  verification: VerificationMeta;
}

export interface SearchAlias {
  id: string;
  entityType: 'place' | 'building' | 'room' | 'department' | 'staff';
  entityId: string;
  aliases: string[];
  needTags: string[];
}

export interface GuidedTour {
  id: string;
  title: string;
  subtitle: string;
  estimatedMinutes?: number;
  stops: Array<{
    order: number;
    placeId: string;
    highlightNote: string;
    imageUrl?: string;
  }>;
  verification: VerificationMeta;
}
