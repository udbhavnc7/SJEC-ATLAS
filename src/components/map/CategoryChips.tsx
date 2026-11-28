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
  onClearAll: () => void;
}

export function CategoryChips({ selected, onToggle, onClearAll }: Props) {
  const isAll = selected.length === 0;

  return (
    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide" role="group" aria-label="Filter places by category">
      {chips.map(({ key, label }) => {
        const active = key === 'all' ? isAll : selected.includes(key as PlaceCategory);
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            onClick={() => {
              if (key === 'all') {
                onClearAll();
              } else {
                onToggle(key as PlaceCategory);
              }
            }}
            className={cn(
              'shrink-0 min-h-[44px] rounded-full px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shadow-sm',
              active
                ? 'bg-atlas-accent text-white'
                : 'bg-surface/95 text-ink-secondary hover:bg-elevated border border-subtle backdrop-blur-sm'
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
