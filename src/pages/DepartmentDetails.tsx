import { EmptyState } from '@/components/common/EmptyState';
import { GraduationCap } from 'lucide-react';

export default function DepartmentDetails() {
  return (
    <div className="p-4">
      <EmptyState
        icon={GraduationCap}
        title="Department Profile"
        description="Sprint 1B: Official department info, HOD card, staff list, and office navigation."
      />
    </div>
  );
}
