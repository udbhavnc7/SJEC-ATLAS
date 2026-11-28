import { EmptyState } from '@/components/common/EmptyState';
import { User } from 'lucide-react';

export default function StaffDetails() {
  return (
    <div className="p-4">
      <EmptyState
        icon={User}
        title="Staff Profile"
        description="Sprint 1B: Staff designation, office location, specializations, and approved contact actions."
      />
    </div>
  );
}
