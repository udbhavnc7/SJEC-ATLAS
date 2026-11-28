import { EmptyState } from '@/components/common/EmptyState';
import { Search as SearchIcon } from 'lucide-react';

export default function SearchPage() {
  return (
    <div className="p-4">
      <EmptyState
        icon={SearchIcon}
        title="Universal Search"
        description="Sprint 1B: Fuzzy search, need-tags, recent searches, and structured results coming next."
      />
    </div>
  );
}
