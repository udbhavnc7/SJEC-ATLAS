import { EmptyState } from '@/components/common/EmptyState';
import { BookOpen } from 'lucide-react';

export default function Directory() {
  return (
    <div className="p-4">
      <EmptyState
        icon={BookOpen}
        title="Campus Directory"
        description="Sprint 1B: Organized directory of all departments, food outlets, shops, labs, and facilities."
      />
    </div>
  );
}
