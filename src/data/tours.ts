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
];
