import type { Floor } from '@/types/atlas';
import { cn } from '@/lib/utils';

interface Props {
  floors: Floor[];
  selectedFloorId?: string;
  onSelectFloor: (floorId: string) => void;
}

export function FloorSelector({ floors, selectedFloorId, onSelectFloor }: Props) {
  if (floors.length === 0) return null;

  return (
    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide" role="tablist" aria-label="Select building floor">
      {floors.map((floor) => {
        const active = floor.id === selectedFloorId;
        return (
          <button
            key={floor.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelectFloor(floor.id)}
            className={cn(
              'inline-flex items-center gap-1.5 shrink-0 rounded-full px-3.5 min-h-[44px] text-xs font-medium transition-colors whitespace-nowrap',
              active
                ? 'bg-atlas-accent text-white shadow-sm'
                : 'bg-surface text-ink-secondary border border-subtle hover:bg-elevated'
            )}
          >
            <span className="tabular-nums font-bold">{floor.shortLabel}</span>
            <span>· {floor.label}</span>
          </button>
        );
      })}
    </div>
  );
}
