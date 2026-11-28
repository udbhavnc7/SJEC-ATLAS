import { EmptyState } from '@/components/common/EmptyState';
import { Building2 } from 'lucide-react';

export default function BuildingPage() {
  return (
    <div className="p-4">
      <EmptyState
        icon={Building2}
        title="Building Overview"
        description="Sprint 1C: Floor directory, indoor SVG explorer, and building details."
      />
    </div>
  );
}
