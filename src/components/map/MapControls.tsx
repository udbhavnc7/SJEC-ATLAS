import { Box, Compass, Layers, LocateFixed, Minus, Navigation2, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

export type MapStyleMode = 'standard' | 'dark' | 'satellite';

interface Props {
  styleMode: MapStyleMode;
  is3D: boolean;
  satelliteAvailable: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onRecenter: () => void;
  onResetNorth: () => void;
  onToggle3D: () => void;
  onLocateOrPickStart: () => void;
  onChangeStyle: (mode: MapStyleMode) => void;
  className?: string;
}

const btnClass =
  'flex h-11 w-11 items-center justify-center rounded-lg border border-subtle bg-surface/95 text-ink-primary shadow-sm backdrop-blur-sm hover:bg-elevated transition-colors';

export function MapControls({
  styleMode,
  is3D,
  satelliteAvailable,
  onZoomIn,
  onZoomOut,
  onRecenter,
  onResetNorth,
  onToggle3D,
  onLocateOrPickStart,
  onChangeStyle,
  className,
}: Props) {
  const cycleStyle = () => {
    if (styleMode === 'standard') {
      onChangeStyle('dark');
    } else if (styleMode === 'dark' && satelliteAvailable) {
      onChangeStyle('satellite');
    } else {
      onChangeStyle('standard');
    }
  };

  return (
    <div className={cn('flex flex-col gap-1.5 z-10', className)}>
      <button
        type="button"
        onClick={onToggle3D}
        aria-pressed={is3D}
        aria-label={is3D ? 'Switch to 2D top-down map' : 'Switch to 3D tilted view'}
        title={is3D ? '3D view active (click for 2D)' : '2D view active (click for 3D)'}
        className={cn(
          btnClass,
          'flex-col gap-0.5 text-[10px] font-bold',
          is3D && 'border-atlas-accent bg-atlas-accent/15 text-atlas-accent'
        )}
      >
        <Box className="h-3.5 w-3.5" />
        <span>{is3D ? '3D' : '2D'}</span>
      </button>

      <button
        type="button"
        onClick={onLocateOrPickStart}
        aria-label="Set starting location manually"
        title="Set starting location"
        className={btnClass}
      >
        <Navigation2 className="h-4 w-4 text-atlas-accent" />
      </button>

      <button
        type="button"
        onClick={onRecenter}
        aria-label="Recenter on SJEC Campus"
        title="Recenter on SJEC"
        className={btnClass}
      >
        <LocateFixed className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onResetNorth}
        aria-label="Reset map north"
        title="Reset north"
        className={btnClass}
      >
        <Compass className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onZoomIn}
        aria-label="Zoom in map"
        className={btnClass}
      >
        <Plus className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onZoomOut}
        aria-label="Zoom out map"
        className={btnClass}
      >
        <Minus className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={cycleStyle}
        aria-label={`Switch map style (current: ${styleMode})`}
        title={
          satelliteAvailable
            ? `Style: ${styleMode}`
            : `Style: ${styleMode} (Satellite unavailable — no tile key configured)`
        }
        className={cn(btnClass, 'flex-col gap-0.5 text-[9px] font-semibold')}
      >
        <Layers className="h-3.5 w-3.5" />
        <span className="uppercase">{styleMode === 'standard' ? 'Std' : styleMode === 'dark' ? 'Drk' : 'Sat'}</span>
      </button>
    </div>
  );
}
