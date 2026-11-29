import { ArrowUpDown, MapPin, Flag, LocateFixed } from 'lucide-react';
import { useState } from 'react';
import type { RouteNode } from '@/types/atlas';
import type { RoutePreference } from '@/types/navigation';
import { cn } from '@/lib/utils';

interface Props {
  nodes: RouteNode[];
  destinationOptions: Array<{ id: string; label: string; aliases: string[] }>;
  originId: string;
  destinationId: string;
  preference: RoutePreference;
  hasCoveredEdges: boolean;
  onChangeOrigin: (nodeId: string) => void;
  onChangeDestination: (nodeId: string) => void;
  onSwap: () => void;
  onChangePreference: (pref: RoutePreference) => void;
  onUseMyLocation: () => void;
}

const prefChips: Array<{ value: RoutePreference; label: string }> = [
  { value: 'fastest', label: 'Fastest' },
  { value: 'avoid_stairs', label: 'Avoid stairs' },
  { value: 'avoid_lifts', label: 'Avoid lifts' },
  { value: 'covered', label: 'Covered' },
];

export function RoutePlannerBar({
  nodes,
  destinationOptions,
  originId,
  destinationId,
  preference,
  hasCoveredEdges,
  onChangeOrigin,
  onChangeDestination,
  onSwap,
  onChangePreference,
  onUseMyLocation,
}: Props) {
  const [destinationQuery, setDestinationQuery] = useState('');
  const destinationLabel = destinationOptions.find((option) => option.id === destinationId)?.label ?? '';
  const matches = destinationOptions.filter((option) =>
    [option.label, ...option.aliases].some((term) => term.toLowerCase().includes(destinationQuery.toLowerCase()))
  );
  const updateDestinationQuery = (value: string) => {
    setDestinationQuery(value);
    const query = value.trim().toLowerCase();
    const exact = destinationOptions.find((option) => option.id === value || [option.label, ...option.aliases].some((term) => term.toLowerCase() === query));
    const byAlias = query ? destinationOptions.find((option) => [option.label, ...option.aliases].some((term) => term.toLowerCase().includes(query))) : undefined;
    if (exact || byAlias) onChangeDestination((exact || byAlias)!.id);
  };
  return (
    <div className="space-y-3 rounded-card border border-subtle bg-surface p-3.5 shadow-sm">
      <div className="flex items-stretch gap-2">
        <div className="flex-1 space-y-2 min-w-0">
          {/* Origin */}
          <div className="flex items-center gap-2 rounded-lg border border-subtle bg-elevated/60 pl-3 pr-1 min-h-[44px]">
            <MapPin className="h-4 w-4 text-atlas-confirmed shrink-0" />
            <label className="sr-only" htmlFor="route-origin">Starting point</label>
            <select id="route-origin" aria-label="Starting point" value={originId} onChange={(e) => onChangeOrigin(e.target.value)} className="w-full bg-transparent text-sm text-ink-primary focus:outline-none truncate">
              {nodes.map((n) => <option key={n.id} value={n.id} className="bg-surface text-ink-primary">From: {n.label}</option>)}
            </select>
            <button type="button" onClick={onUseMyLocation} aria-label="Use my current location" title="Use my current location" className="rounded-md p-2 text-atlas-accent hover:bg-surface"><LocateFixed className="h-4 w-4" /></button>
          </div>

          {/* Destination */}
          <label className="flex items-center gap-2 rounded-lg border border-subtle bg-elevated/60 px-3 min-h-[44px]">
            <Flag className="h-4 w-4 text-atlas-accent shrink-0" />
            <span className="sr-only">Destination</span>
            <input aria-label="Destination" list="route-destinations" value={destinationQuery || destinationLabel} onChange={(e) => updateDestinationQuery(e.target.value)} placeholder="Search rooms, offices, buildings…" className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none truncate" />
            <datalist id="route-destinations">{(destinationQuery ? matches : destinationOptions).map((option) => <option key={option.id} value={option.label} />)}</datalist>
          </label>
          {destinationQuery.trim() && matches.length === 0 && <p className="px-2 text-xs text-amber-700 dark:text-amber-300">No mapped room or office matches “{destinationQuery}”.</p>}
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
      <p className="px-1 text-[11px] text-ink-muted">Avoid stairs prefers a lift; Avoid lifts prefers stairs when those routes are mapped.</p>
    </div>
  );
}
