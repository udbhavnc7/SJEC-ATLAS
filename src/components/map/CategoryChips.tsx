import {
  Compass,
  Utensils,
  ShoppingBag,
  GraduationCap,
  FlaskConical,
  Theater,
  Building2,
  type LucideIcon,
} from 'lucide-react';
import type { PlaceCategory } from '@/types/atlas';
import { cn } from '@/lib/utils';

interface CategoryChip {
  key: PlaceCategory | 'all';
  label: string;
  accessibleLabel?: string;
  icon: LucideIcon;
}

const chips: CategoryChip[] = [
  { key: 'all', label: 'All', icon: Compass },
  { key: 'food', label: 'Food', accessibleLabel: 'Food & Dining', icon: Utensils },
  { key: 'shop', label: 'Shops', accessibleLabel: 'Shops & Services', icon: ShoppingBag },
  { key: 'department', label: 'Departments', accessibleLabel: 'Academic Departments', icon: GraduationCap },
  { key: 'lab', label: 'Labs', accessibleLabel: 'Labs & Classrooms', icon: FlaskConical },
  { key: 'hall', label: 'Halls', accessibleLabel: 'Halls & Venues', icon: Theater },
  { key: 'facility', label: 'Facilities', icon: Building2 },
];

interface Props {
  selected: PlaceCategory[];
  onToggle: (cat: PlaceCategory) => void;
  onClearAll: () => void;
}

export function CategoryChips({ selected, onToggle, onClearAll }: Props) {
  const isAll = selected.length === 0;

  return (
    <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide" role="group" aria-label="Filter places by category">
      {chips.map(({ key, label, accessibleLabel, icon: Icon }) => {
        const active = key === 'all' ? isAll : selected.includes(key as PlaceCategory);
        const chipClass = cn(
          'shrink-0 inline-flex items-center gap-1.5 min-h-[40px] rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-150 whitespace-nowrap shadow-sm active:scale-95',
          active
            ? 'bg-atlas-accent text-white shadow-md'
            : 'glass text-ink-secondary hover:text-ink-primary hover:bg-surface border border-subtle/80'
        );
        const contents = (
          <>
            <Icon className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-white' : 'text-ink-muted')} />
            {label}
          </>
        );
        if (key === 'all') {
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={onClearAll}
              className={chipClass}
            >
              {contents}
            </button>
          );
        }
        return (
          <label key={key} className="cursor-pointer">
            <input
              type="checkbox"
              aria-label={accessibleLabel ?? label}
              checked={active}
              onChange={() => onToggle(key)}
              className="sr-only"
            />
            <span className={chipClass}>{contents}</span>
          </label>
        );
      })}
    </div>
  );
}
