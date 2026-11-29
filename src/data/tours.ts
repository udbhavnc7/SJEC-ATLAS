import type { GuidedTour } from '../types/atlas';
import { SAMPLE_PLACEHOLDER_META } from './seedMeta';

export const guidedTours: GuidedTour[] = [
  {
    id: 'tour-first-day',
    title: 'First-Day SJEC Campus Orientation',
    subtitle: 'Essential academic blocks, auditoriums, and student outlets (sample sequence).',
    estimatedMinutes: 20,
    stops: [
      { order: 1, placeId: 'plc-prerana-hall', highlightNote: 'Start at Prerana Hall on the ground floor of Academic Block III.' },
      { order: 2, placeId: 'plc-lab-3502', highlightNote: 'Explore Room 3502 (CS01 / NoSQL / SSCD Lab) on Floor 5 of AB-III.' },
      { order: 3, placeId: 'plc-kalam-auditorium', highlightNote: 'Visit Kalam Auditorium on Floor 5 of Academic Block II.' },
      { order: 4, placeId: 'plc-lassi-cafe', highlightNote: 'Wrap up with campus refreshments at Lassi Cafe.' },
    ],
    verification: SAMPLE_PLACEHOLDER_META,
  },
  {
    id: 'tour-academic-halls',
    title: 'Academic Blocks & Auditoriums',
    subtitle: 'Halls and auditoriums across AB-I, AB-II and AB-III (sample sequence — pending survey).',
    estimatedMinutes: 25,
    stops: [
      { order: 1, placeId: 'plc-prerana-hall', highlightNote: 'Start at Prerana Hall on the ground floor of Academic Block III.' },
      { order: 2, placeId: 'plc-kalam-auditorium', highlightNote: 'Cross to Academic Block II to see Kalam Auditorium on Floor 5.' },
      { order: 3, placeId: 'plc-spoorthi-hall', highlightNote: 'Return to AB-III and head up to the Spoorthi Conference Hall on Floor 7.' },
      { order: 4, placeId: 'plc-frfred-hall', highlightNote: 'Finish at Fr Fred Memorial Hall in the Academic Block I basement.' },
    ],
    verification: SAMPLE_PLACEHOLDER_META,
  },
  {
    id: 'tour-food-and-services',
    title: 'Food & Student Services',
    subtitle: 'Campus refreshments, stationery and the Central Library (sample sequence — pending survey).',
    estimatedMinutes: 15,
    stops: [
      { order: 1, placeId: 'plc-lassi-cafe', highlightNote: 'Begin at Lassi Cafe & Cafeteria near the Josarena junction.' },
      { order: 2, placeId: 'plc-canteen', highlightNote: 'Visit the SJEC Canteen in the west campus block.' },
      { order: 3, placeId: 'plc-stationery', highlightNote: 'Pick up notebooks and printing supplies next door at Campus Stationery Shop.' },
      { order: 4, placeId: 'plc-central-library', highlightNote: 'End at the standalone Central Library in front of Academic Block II.' },
    ],
    verification: SAMPLE_PLACEHOLDER_META,
  },
];
