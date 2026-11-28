import type { Department } from '../types/atlas';
import { SAMPLE_PLACEHOLDER_META } from './seedMeta';

export const departments: Department[] = [
  {
    id: 'dept-cse',
    officialName: 'Computer Science & Engineering',
    abbreviation: 'CSE',
    description: 'Sample department record — verify current official structure, HOD, and contacts from https://sjec.ac.in/.',
    placeId: 'plc-dept-cse',
    buildingId: 'bld-ab3',
    floorId: 'flr-ab3-5',
    hodStaffId: 'staff-sample-hod-cse',
    verification: SAMPLE_PLACEHOLDER_META,
  },
];
