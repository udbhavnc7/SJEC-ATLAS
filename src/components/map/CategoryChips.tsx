import type { PlaceCategory } from '@/types/atlas';
import { cn } from '@/lib/utils';

interface CategoryChip {
  key: PlaceCategory | 'all';
  label: string;
}

const chips: CategoryChip[] = [
  { key: 'all', label: 'All' },
  { key: 'food', label: 'Food' },
  { key: 'shop', label: 'Shops' },
  { key: 'department', label: 'Departments' },
  { key: 'lab', label: 'Labs' },
  { key: 'hall', label: 'Halls' },
  { key: 'facility', label: 'Facilities' },
];

interface Props {
  selected: PlaceCategory[];
  onToggle: (cat: PlaceCategory) => void;
}

export function CategoryChips({ selected, onToggle }: Props) {
  const isAll = selected.length === 0;

  return (
    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
      {chips.map(({ key, label }) => {
        const active = key === 'all' ? isAll : selected.includes(key as PlaceCategory);
        return (
          <button
            key={key}
            onClick={() => {
              if (key === 'all') {
                // Clear all filters — handled by parent via empty array
                if (!isAll) onToggle(selected[0]);
              } else {
                onToggle(key as PlaceCategory);
              }
            }}
            className={cn(
              'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
              active
                ? 'bg-atlas-accent text-white shadow-sm'
                : 'bg-elevated text-ink-secondary hover:bg-surface border border-subtle'
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
