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
  icon: LucideIcon;
}

const chips: CategoryChip[] = [
  { key: 'all', label: 'All', icon: Compass },
  { key: 'food', label: 'Food', icon: Utensils },
  { key: 'shop', label: 'Shops', icon: ShoppingBag },
  { key: 'department', label: 'Departments', icon: GraduationCap },
  { key: 'lab', label: 'Labs', icon: FlaskConical },
  { key: 'hall', label: 'Halls', icon: Theater },
  { key: 'facility', label: 'Facilities', icon: Building2 },
];

interface Props {
  selected: PlaceCategory[];
  onToggle: (cat: PlaceCategory) => void;
  onClearAll: () => void;
  /** Keep the row on one line and let it scroll on narrow map overlays. */
  scroll?: boolean;
}

export function CategoryChips({ selected, onToggle, onClearAll, scroll = false }: Props) {
  const isAll = selected.length === 0;

  return (
    <div
      className={cn(
        'flex gap-1.5 pb-1',
        scroll
          ? 'overflow-x-auto scrollbar-hide [mask-image:linear-gradient(to_right,black_calc(100%-26px),transparent)]'
          : 'flex-wrap'
      )}
      role="group"
      aria-label="Filter places by category"
    >
      {chips.map(({ key, label, icon: Icon }) => {
        const active = key === 'all' ? isAll : selected.includes(key as PlaceCategory);
        const chipClass = cn(
          'shrink-0 inline-flex items-center gap-1 min-h-[36px] rounded-full px-2.5 py-1 text-[11px] font-medium transition-all duration-150 whitespace-nowrap shadow-sm active:scale-95',
          active
            ? 'bg-atlas-accent text-white shadow-md'
            : 'glass text-ink-secondary hover:text-ink-primary hover:bg-surface border border-subtle/80'
        );
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            onClick={() => key === 'all' ? onClearAll() : onToggle(key)}
            className={chipClass}
          >
            <Icon className={cn('h-3 w-3 shrink-0', active ? 'text-white' : 'text-ink-muted')} />
            {label}
          </button>
        );
      })}
    </div>
  );
}
