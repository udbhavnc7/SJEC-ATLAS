# SJEC ATLAS — System Architecture & Canonical Data Model

This document is the technical blueprint for Antigravity across all phases (0 through 6). Keep `src/types/` strictly synchronized with the schemas below.

---

## 1. Architectural Overview

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                        UI Layer (React + Tailwind)                      │
│  Explore │ Search │ Directory │ Saved │ Details │ FloorView │ ActiveNav │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ Hooks (usePlace, useSearch, useRoute...)
┌───────────────────────────────▼─────────────────────────────────────────┐
│                   Service Layer (src/services/)                         │
│   DataRepository Interface  ──► LocalDataRepository (Phases 0–5)        │
│                             ──► SupabaseDataRepository (Phase 6)        │
└──────────┬──────────────────────────────┬───────────────────────────────┘
           │                              │
┌──────────▼──────────────┐    ┌──────────▼───────────────────────────────┐
│   Pure TS Engines       │    │          Data & Static Assets            │
│  • engines/search/      │    │  • src/data/*.ts (Canonical JSON/TS)     │
│  • engines/routing/     │    │  • public/floors/<bld>/<flr>.svg         │
│  • engines/positioning/ │    │  • public/images/ (Verified only)        │
│  • engines/mapping/     │    │  • localStorage (Saved, Recents, Prefs)  │
└─────────────────────────┘    └──────────────────────────────────────────┘
```

---

## 2. Canonical TypeScript Data Model (`src/types/atlas.ts`)

Every important entity embeds or links to `VerificationMeta` and uses stable slug IDs so Map, Search, Directory, Saved, and Routing always point to the exact same canonical object.

```ts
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
  verifiedAt?: string; // ISO date e.g. "2026-11-28"
  updatedAt: string;   // ISO date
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
  id: string;                 // e.g. "bld-ab3"
  name: string;               // e.g. "Academic Block III"
  abbreviation: string;       // e.g. "AB-III"
  description?: string;
  center: LngLat;
  footprintPolygon?: LngLat[]; // GeoJSON ring coordinates
  entranceNodeIds: string[];
  accessibleEntranceNodeIds?: string[];
  floorIds: string[];
  imageUrl?: string;
  hasIndoorMap: boolean;
  verification: VerificationMeta;
}

export interface Floor {
  id: string;                 // e.g. "flr-ab3-5"
  buildingId: string;
  label: string;              // Exact SJEC label: "Basement", "Ground", "Floor 5"
  shortLabel: string;         // "B", "G", "5"
  levelOrder: number;         // -1, 0, 1, 2...
  svgAssetPath?: string;      // e.g. "/floors/ab3/floor-5.svg"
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
  id: string;                 // e.g. "rm-ab3-3502"
  buildingId: string;
  floorId: string;
  roomNumber?: string;        // e.g. "3502"
  name: string;               // e.g. "CS01 / NoSQL / SSCD Lab"
  type: RoomType;
  description?: string;
  svgElementId?: string;      // Matches id="..." inside floor SVG
  svgCenter?: SvgPoint;
  entranceNodeId?: string;    // Link to RouteNode for navigation
  placeId?: string;           // Canonical CampusPlace link if discoverable
  verification: VerificationMeta;
}

export interface PlaceContact {
  id: string;
  type: 'phone' | 'whatsapp' | 'email' | 'website';
  value: string;              // E.164 phone or official email
  displayLabel: string;       // e.g. "Department Office", "Shop Counter"
  approvedForPublic: boolean;
}

export interface PlaceHoursEntry {
  day: 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
  openTime?: string;          // "08:30" (24h)
  closeTime?: string;         // "17:00"
  isClosed?: boolean;
  note?: string;              // e.g. "Closed on 2nd Saturdays"
}

export interface CampusPlace {
  id: string;                 // Canonical ID e.g. "plc-lassi-cafe"
  name: string;
  category: PlaceCategory;
  shortDescription?: string;
  longDescription?: string;
  buildingId?: string;
  floorId?: string;
  roomId?: string;
  landmarkNote?: string;      // e.g. "Near Academic Block II entrance"
  coordinates?: LngLat;
  routeNodeId?: string;       // Primary navigable graph node
  imageUrls?: string[];
  contacts: PlaceContact[];
  hours?: PlaceHoursEntry[];
  hoursConfirmed: boolean;
  temporaryClosureNote?: string;
  hasMenu?: boolean;
  departmentId?: string;      // If this place is a department office
  popular?: boolean;
  verification: VerificationMeta;
}

export interface MenuCategory {
  id: string;
  placeId: string;
  name: string;               // e.g. "Lassi", "Snacks", "Printing & Binding"
  sortOrder: number;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  placeId: string;
  name: string;
  description?: string;
  price: number | null;       // null => render "Price not verified"
  currency: 'INR';
  imageUrl?: string;
  availability: 'available' | 'out_of_stock' | 'seasonal' | 'unconfirmed';
  updatedAt: string;
  verification: VerificationMeta;
}

export interface Department {
  id: string;                 // e.g. "dept-cse"
  officialName: string;       // e.g. "Computer Science & Engineering"
  abbreviation: string;       // e.g. "CSE"
  description?: string;
  placeId: string;            // Canonical place record for office location & map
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
  approvedWorkPhone?: string; // NEVER personal mobile without explicit approval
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
  label: string;              // Human-readable landmark e.g. "AB-III Main Entrance"
  environment: 'outdoor' | 'indoor';
  buildingId?: string;
  floorId?: string;
  coordinates?: LngLat;       // Required if outdoor
  svgPoint?: SvgPoint;        // Required if indoor
  qrCheckpointCode?: string;  // Optional verified QR anchor ID
  landmarkPhotoUrl?: string;
  verification: VerificationMeta;
}

export type EdgeConnectionType =
  | 'outdoor_path'
  | 'corridor'
  | 'stairs'
  | 'elevator'
  | 'ramp'
  | 'doorway';

export interface RouteEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  distanceMeters: number;
  connectionType: EdgeConnectionType;
  bidirectional: boolean;
  stepFree?: boolean;         // undefined = not surveyed; ONLY true when verified
  covered?: boolean;          // undefined = not surveyed; ONLY true when verified
  isAvailable: boolean;
  closureReason?: string;
  verification: VerificationMeta;
}

export interface SearchAlias {
  id: string;
  entityType: 'place' | 'building' | 'room' | 'department' | 'staff';
  entityId: string;
  aliases: string[];          // Abbreviations, typos, common names
  needTags: string[];         // e.g. ["printing", "photocopy", "xerox", "lunch", "drink"]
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
```

---

## 3. Shareable URL Deep-Link Schema (Inspired by `map.psu.edu` & `sjec-navigator`)

Keep map state shareable and bookmarkable via React Router + URL search params:
- **Home / Explore with category filters:** `/?cat=food,shop`
- **Selected place on map:** `/?place=plc-lassi-cafe`
- **Open specific building & floor:** `/building/bld-ab3?floor=flr-ab3-5&room=rm-ab3-3502`
- **Route preview / shared directions:** `/navigate?from=node-main-gate&to=node-rm-3502&mode=fastest`
- **QR checkpoint anchor scan:** `/?startNode=node-ab3-f5-stairs` (sets confirmed origin and opens quick destination picker or active route recovery)

---

## 4. Routing Preferences & Positioning Contracts (`src/types/navigation.ts`)

```ts
export type RoutePreference =
  | 'fastest'
  | 'avoid_stairs'
  | 'avoid_lifts'
  | 'covered';

export type PositionConfidence = 'confirmed' | 'estimated' | 'unavailable';

export interface UserPositionState {
  confidence: PositionConfidence;
  source: 'qr_checkpoint' | 'manual_selection' | 'gps' | 'step_estimate' | 'none';
  nodeId?: string;
  buildingId?: string;
  floorId?: string;
  coordinates?: LngLat;
  accuracyMeters?: number;
  headingDegrees?: number;
  updatedAt: number;
}

export interface RouteStep {
  index: number;
  fromNodeId: string;
  toNodeId: string;
  instruction: string;        // e.g. "Take the stairs up to Floor 5"
  distanceMeters: number;
  environment: 'outdoor' | 'indoor';
  buildingId?: string;
  floorId?: string;
  transitionType?: 'enter_building' | 'exit_building' | 'floor_change' | 'arrive';
  landmarkPhotoUrl?: string;
}

export interface ComputedRoute {
  status: 'ok' | 'no_verified_path' | 'same_node';
  originNodeId: string;
  destinationNodeId: string;
  preference: RoutePreference;
  nodeIds: string[];
  edges: RouteEdge[];
  steps: RouteStep[];
  totalDistanceMeters: number;
  estimatedWalkMinutes: number | null; // null if distances unverified
  isVerifiedStepFree: boolean;
  isVerifiedCovered: boolean;
  hasUnverifiedSegments: boolean;
}
```
