import { ArrowUpDown, MapPin, Flag } from 'lucide-react';
import type { RouteNode } from '@/types/atlas';
import type { RoutePreference } from '@/types/navigation';
import { cn } from '@/lib/utils';

interface Props {
  nodes: RouteNode[];
  originId: string;
  destinationId: string;
  preference: RoutePreference;
  hasCoveredEdges: boolean;
  onChangeOrigin: (nodeId: string) => void;
  onChangeDestination: (nodeId: string) => void;
  onSwap: () => void;
  onChangePreference: (pref: RoutePreference) => void;
}

const prefChips: Array<{ value: RoutePreference; label: string }> = [
  { value: 'fastest', label: 'Fastest' },
  { value: 'avoid_stairs', label: 'Avoid stairs' },
  { value: 'avoid_lifts', label: 'Avoid lifts' },
  { value: 'covered', label: 'Covered' },
];

export function RoutePlannerBar({
  nodes,
  originId,
  destinationId,
  preference,
  hasCoveredEdges,
  onChangeOrigin,
  onChangeDestination,
  onSwap,
  onChangePreference,
}: Props) {
  return (
    <div className="space-y-3 rounded-card border border-subtle bg-surface p-3.5 shadow-sm">
      <div className="flex items-stretch gap-2">
        <div className="flex-1 space-y-2 min-w-0">
          {/* Origin */}
          <label className="flex items-center gap-2 rounded-lg border border-subtle bg-elevated/60 px-3 min-h-[44px]">
            <MapPin className="h-4 w-4 text-atlas-confirmed shrink-0" />
            <span className="sr-only">Starting point</span>
            <select
              aria-label="Starting point"
              value={originId}
              onChange={(e) => onChangeOrigin(e.target.value)}
              className="w-full bg-transparent text-sm text-ink-primary focus:outline-none truncate"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id} className="bg-surface text-ink-primary">
                  From: {n.label}
                </option>
              ))}
            </select>
          </label>

          {/* Destination */}
          <label className="flex items-center gap-2 rounded-lg border border-subtle bg-elevated/60 px-3 min-h-[44px]">
            <Flag className="h-4 w-4 text-atlas-accent shrink-0" />
            <span className="sr-only">Destination</span>
            <select
              aria-label="Destination"
              value={destinationId}
              onChange={(e) => onChangeDestination(e.target.value)}
              className="w-full bg-transparent text-sm text-ink-primary focus:outline-none truncate"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id} className="bg-surface text-ink-primary">
                  To: {n.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Swap button */}
        <button
          type="button"
          onClick={onSwap}
          aria-label="Swap origin and destination"
          className="flex w-11 shrink-0 items-center justify-center rounded-lg border border-subtle bg-elevated hover:bg-surface text-ink-secondary hover:text-ink-primary transition-colors"
        >
          <ArrowUpDown className="h-4 w-4" />
        </button>
      </div>

      {/* Preference Chips */}
      <div className="flex gap-2 overflow-x-auto pb-0.5 scrollbar-hide" role="group" aria-label="Route preference">
        {prefChips.map((chip) => {
          const disabled = chip.value === 'covered' && !hasCoveredEdges;
          const active = preference === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              title={disabled ? 'Covered walkways not yet surveyed' : undefined}
              onClick={() => onChangePreference(chip.value)}
              className={cn(
                'shrink-0 rounded-full px-3.5 min-h-[40px] text-xs font-medium transition-colors whitespace-nowrap',
                disabled && 'opacity-50 cursor-not-allowed bg-elevated text-ink-muted border border-subtle',
                !disabled && active && 'bg-atlas-accent text-white shadow-sm',
                !disabled && !active && 'bg-elevated text-ink-secondary border border-subtle hover:bg-surface'
              )}
            >
              {chip.label}
              {disabled ? ' (unsurveyed)' : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}
