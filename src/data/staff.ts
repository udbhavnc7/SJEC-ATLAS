import type { StaffMember } from '../types/atlas';
import { SAMPLE_PLACEHOLDER_META } from './seedMeta';

// PRIVACY RULE: Never add private personal mobile numbers. Use only official institutional emails & approved work contacts.
export const staff: StaffMember[] = [
  {
    id: 'staff-sample-hod-cse',
    name: 'Department Head (Sample Placeholder)',
    designation: 'Professor & HOD',
    departmentId: 'dept-cse',
    officeBuildingId: 'bld-ab3',
    officeFloorId: 'flr-ab3-5',
    officeLocationNote: 'Verify exact office room during department survey',
    visibilityStatus: 'public',
    verification: SAMPLE_PLACEHOLDER_META,
  },
];
