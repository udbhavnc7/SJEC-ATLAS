import type { Building } from '../types/atlas';
import { OFFICIAL_SEED_META, SAMPLE_PLACEHOLDER_META } from './seedMeta';

export const buildings: Building[] = [
  {
    id: 'bld-ab1',
    name: 'Academic Block I',
    abbreviation: 'AB-I',
    description: 'Academic block housing Fr Fred Memorial Hall (Basement) and classrooms/departments.',
    center: { lat: 12.9105, lng: 74.8981 },
    entranceNodeIds: ['node-ab1-main-ent'],
    floorIds: ['flr-ab1-b'],
    hasIndoorMap: true,
    verification: OFFICIAL_SEED_META,
  },
  {
    id: 'bld-ab2',
    name: 'Academic Block II',
    abbreviation: 'AB-II',
    description: 'Academic block housing Kalam Auditorium on the fifth floor.',
    center: { lat: 12.9102, lng: 74.8986 },
    entranceNodeIds: ['node-ab2-main-ent'],
    floorIds: ['flr-ab2-5'],
    hasIndoorMap: true,
    verification: OFFICIAL_SEED_META,
  },
  {
    id: 'bld-ab3',
    name: 'Academic Block III',
    abbreviation: 'AB-III',
    description: 'Academic block housing Prerana Hall (Ground), CS01/NoSQL/SSCD Lab (Floor 5), and Spoorthi Conference Hall (Floor 7).',
    center: { lat: 12.9098, lng: 74.8991 },
    entranceNodeIds: ['node-ab3-main-ent'],
    floorIds: ['flr-ab3-0', 'flr-ab3-5', 'flr-ab3-7'],
    hasIndoorMap: true,
    verification: OFFICIAL_SEED_META,
  },
  {
    id: 'bld-admin',
    name: 'Administrative Block',
    abbreviation: 'Admin',
    description: 'Campus reception and administrative offices (floor plan pending survey).',
    center: { lat: 12.9106, lng: 74.8988 },
    entranceNodeIds: ['node-central-plaza'],
    floorIds: [],
    hasIndoorMap: false,
    verification: SAMPLE_PLACEHOLDER_META,
  },
];
