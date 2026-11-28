import { EmptyState } from '@/components/common/EmptyState';
import { Navigation } from 'lucide-react';

export default function NavigationPage() {
  return (
    <div className="p-4">
      <EmptyState
        icon={Navigation}
        title="Navigation"
        description="Sprint 1C: Route planner, turn-by-turn instructions, and active navigation HUD."
      />
    </div>
  );
}
