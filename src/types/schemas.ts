import { z } from 'zod';

export const VerificationStatusSchema = z.enum([
  'verified',
  'needs_review',
  'unverified',
  'temporarily_unavailable',
]);

export const DataOriginSchema = z.enum([
  'official_sjec',
  'campus_survey',
  'shop_confirmed',
  'sample_placeholder',
]);

export const VerificationMetaSchema = z.object({
  status: VerificationStatusSchema,
  origin: DataOriginSchema,
  source: z.string().min(1),
  verifiedBy: z.string().optional(),
  verifiedAt: z.string().optional(),
  updatedAt: z.string().min(1),
  notes: z.string().optional(),
});

export const LngLatSchema = z.object({
  lng: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
});

export const SvgPointSchema = z.object({
  x: z.number(),
  y: z.number(),
});

export const PlaceCategorySchema = z.enum([
  'food',
  'shop',
  'department',
  'lab',
  'classroom',
  'hall',
  'facility',
  'sports',
  'admin',
]);

export const BuildingSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  abbreviation: z.string().min(1),
  description: z.string().optional(),
  center: LngLatSchema,
  footprintPolygon: z.array(LngLatSchema).optional(),
  entranceNodeIds: z.array(z.string()),
  accessibleEntranceNodeIds: z.array(z.string()).optional(),
  floorIds: z.array(z.string()),
  imageUrl: z.string().optional(),
  hasIndoorMap: z.boolean(),
  verification: VerificationMetaSchema,
});

export const FloorSchema = z.object({
  id: z.string().min(1),
  buildingId: z.string().min(1),
  label: z.string().min(1),
  shortLabel: z.string().min(1),
  levelOrder: z.number().int(),
  svgAssetPath: z.string().optional(),
  svgViewBox: z.object({ width: z.number().positive(), height: z.number().positive() }).optional(),
  verification: VerificationMetaSchema,
});

export const RoomTypeSchema = z.enum([
  'classroom',
  'lab',
  'office',
  'auditorium',
  'seminar_hall',
  'restroom',
  'stairs',
  'elevator',
  'ramp',
  'utility',
]);

export const RoomSchema = z.object({
  id: z.string().min(1),
  buildingId: z.string().min(1),
  floorId: z.string().min(1),
  roomNumber: z.string().optional(),
  name: z.string().min(1),
  type: RoomTypeSchema,
  description: z.string().optional(),
  svgElementId: z.string().optional(),
  svgCenter: SvgPointSchema.optional(),
  entranceNodeId: z.string().optional(),
  placeId: z.string().optional(),
  verification: VerificationMetaSchema,
});

export const PlaceContactSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['phone', 'whatsapp', 'email', 'website']),
  value: z.string().min(1),
  displayLabel: z.string().min(1),
  approvedForPublic: z.boolean(),
});

export const PlaceHoursEntrySchema = z.object({
  day: z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
  openTime: z.string().optional(),
  closeTime: z.string().optional(),
  isClosed: z.boolean().optional(),
  note: z.string().optional(),
});

export const CampusPlaceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: PlaceCategorySchema,
  shortDescription: z.string().optional(),
  longDescription: z.string().optional(),
  buildingId: z.string().optional(),
  floorId: z.string().optional(),
  roomId: z.string().optional(),
  landmarkNote: z.string().optional(),
  coordinates: LngLatSchema.optional(),
  routeNodeId: z.string().optional(),
  imageUrls: z.array(z.string()).optional(),
  contacts: z.array(PlaceContactSchema),
  hours: z.array(PlaceHoursEntrySchema).optional(),
  hoursConfirmed: z.boolean(),
  temporaryClosureNote: z.string().optional(),
  hasMenu: z.boolean().optional(),
  departmentId: z.string().optional(),
  popular: z.boolean().optional(),
  localization: z.object({
    names: z.object({
      en: z.object({ text: z.string().min(1), script: z.string().min(1), transliteration: z.string().optional(), pronunciation: z.string().optional() }).optional(),
      hi: z.object({ text: z.string().min(1), script: z.string().min(1), transliteration: z.string().optional(), pronunciation: z.string().optional() }).optional(),
      kn: z.object({ text: z.string().min(1), script: z.string().min(1), transliteration: z.string().optional(), pronunciation: z.string().optional() }).optional(),
      ml: z.object({ text: z.string().min(1), script: z.string().min(1), transliteration: z.string().optional(), pronunciation: z.string().optional() }).optional(),
      tcy: z.object({ text: z.string().min(1), script: z.string().min(1), transliteration: z.string().optional(), pronunciation: z.string().optional() }).optional(),
      kok: z.object({ text: z.string().min(1), script: z.string().min(1), transliteration: z.string().optional(), pronunciation: z.string().optional() }).optional(),
    }).optional(),
    aliases: z.object({
      en: z.array(z.string().min(1)).optional(),
      hi: z.array(z.string().min(1)).optional(),
      kn: z.array(z.string().min(1)).optional(),
      ml: z.array(z.string().min(1)).optional(),
      tcy: z.array(z.string().min(1)).optional(),
      kok: z.array(z.string().min(1)).optional(),
    }).optional(),
    inflections: z.object({
      en: z.object({ gen: z.string().min(1).optional(), dat: z.string().min(1).optional(), loc: z.string().min(1).optional() }).optional(),
      hi: z.object({ gen: z.string().min(1).optional(), dat: z.string().min(1).optional(), loc: z.string().min(1).optional() }).optional(),
      kn: z.object({ gen: z.string().min(1).optional(), dat: z.string().min(1).optional(), loc: z.string().min(1).optional() }).optional(),
      ml: z.object({ gen: z.string().min(1).optional(), dat: z.string().min(1).optional(), loc: z.string().min(1).optional() }).optional(),
      tcy: z.object({ gen: z.string().min(1).optional(), dat: z.string().min(1).optional(), loc: z.string().min(1).optional() }).optional(),
      kok: z.object({ gen: z.string().min(1).optional(), dat: z.string().min(1).optional(), loc: z.string().min(1).optional() }).optional(),
    }).optional(),
    reviewStatus: z.object({
      en: z.enum(['draft', 'native_reviewed']).optional(),
      hi: z.enum(['draft', 'native_reviewed']).optional(),
      kn: z.enum(['draft', 'native_reviewed']).optional(),
      ml: z.enum(['draft', 'native_reviewed']).optional(),
      tcy: z.enum(['draft', 'native_reviewed']).optional(),
      kok: z.enum(['draft', 'native_reviewed']).optional(),
    }).optional(),
  }).optional(),
  verification: VerificationMetaSchema,
});

export const MenuCategorySchema = z.object({
  id: z.string().min(1),
  placeId: z.string().min(1),
  name: z.string().min(1),
  sortOrder: z.number().int(),
});

export const MenuItemSchema = z.object({
  id: z.string().min(1),
  categoryId: z.string().min(1),
  placeId: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  price: z.number().nonnegative().nullable(),
  currency: z.literal('INR'),
  imageUrl: z.string().optional(),
  availability: z.enum(['available', 'out_of_stock', 'seasonal', 'unconfirmed']),
  updatedAt: z.string().min(1),
  verification: VerificationMetaSchema,
});

export const DepartmentSchema = z.object({
  id: z.string().min(1),
  officialName: z.string().min(1),
  abbreviation: z.string().min(1),
  description: z.string().optional(),
  placeId: z.string().min(1),
  buildingId: z.string().optional(),
  floorId: z.string().optional(),
  roomId: z.string().optional(),
  officialEmail: z.string().email().optional(),
  officialPhone: z.string().optional(),
  hodStaffId: z.string().optional(),
  officeHoursNote: z.string().optional(),
  verification: VerificationMetaSchema,
});

export const StaffMemberSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    designation: z.string().min(1),
    departmentId: z.string().min(1),
    officialEmail: z.string().email().optional(),
    approvedWorkPhone: z.string().optional(),
    officeBuildingId: z.string().optional(),
    officeFloorId: z.string().optional(),
    officeRoomId: z.string().optional(),
    officeLocationNote: z.string().optional(),
    officeHoursNote: z.string().optional(),
    specializations: z.array(z.string()).optional(),
    photoUrl: z.string().optional(),
    visibilityStatus: z.enum(['public', 'department_only', 'hidden']),
    verification: VerificationMetaSchema,
  })
  .strict();

export const RouteNodeSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    'campus_gate',
    'outdoor_junction',
    'building_entrance',
    'indoor_junction',
    'room_door',
    'stairs_landing',
    'elevator_landing',
    'ramp_node',
    'destination',
  ]),
  label: z.string().min(1),
  environment: z.enum(['outdoor', 'indoor']),
  buildingId: z.string().optional(),
  floorId: z.string().optional(),
  coordinates: LngLatSchema.optional(),
  svgPoint: SvgPointSchema.optional(),
  qrCheckpointCode: z.string().optional(),
  landmarkPhotoUrl: z.string().optional(),
  verification: VerificationMetaSchema,
});

export const RouteEdgeSchema = z.object({
  id: z.string().min(1),
  fromNodeId: z.string().min(1),
  toNodeId: z.string().min(1),
  distanceMeters: z.number().positive(),
  connectionType: z.enum(['outdoor_path', 'corridor', 'stairs', 'elevator', 'ramp', 'doorway']),
  bidirectional: z.boolean(),
  stepFree: z.boolean().optional(),
  covered: z.boolean().optional(),
  isAvailable: z.boolean(),
  closureReason: z.string().optional(),
  verification: VerificationMetaSchema,
});

export const SearchAliasSchema = z.object({
  id: z.string().min(1),
  entityType: z.enum(['place', 'building', 'room', 'department', 'staff']),
  entityId: z.string().min(1),
  aliases: z.array(z.string()),
  needTags: z.array(z.string()),
});

export const GuidedTourSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  estimatedMinutes: z.number().positive().optional(),
  stops: z.array(
    z.object({
      order: z.number().int().positive(),
      placeId: z.string().min(1),
      highlightNote: z.string().min(1),
      imageUrl: z.string().optional(),
    })
  ),
  verification: VerificationMetaSchema,
});
