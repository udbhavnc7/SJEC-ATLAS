import { useState } from 'react';
import { ChevronDown, ChevronUp, Footprints, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { MessageText } from '@/ui-v2/i18n';

type Sensitivity = 'firm' | 'normal' | 'light';

interface Props {
  stepCount: number;
  onManualStep: () => void;
}

export function StepCalibrator({ stepCount, onManualStep }: Props) {
  const { prefs, setStepLengthMeters } = usePreferences();
  const [open, setOpen] = useState(false);
  const [sensitivity, setSensitivity] = useState<Sensitivity>('normal');

  return (
    <div className="rounded-card border border-subtle bg-surface">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-3.5 min-h-[44px] text-xs font-medium text-ink-secondary hover:text-ink-primary"
      >
        <span className="inline-flex items-center gap-1.5">
          <Footprints className="h-4 w-4 text-atlas-accent" />
          <MessageText source={"Step Calibration ·"} afterSpace /><span className="tabular-nums">{prefs.stepLengthMeters.toFixed(2)} <MessageText source={"m"} /></span> ({stepCount} <MessageText source={"steps)"} /></span>
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {open && (
        <div className="border-t border-subtle p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-ink-secondary"><MessageText source={"Step length"} /></span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="min-h-[40px] min-w-[40px]"
                aria-label="Decrease step length"
                onClick={() => setStepLengthMeters(prefs.stepLengthMeters - 0.05)}
              >
                <Minus className="h-3.5 w-3.5" />
              </Button>
              <span className="tabular-nums text-sm font-semibold text-ink-primary min-w-[60px] text-center">
                {prefs.stepLengthMeters.toFixed(2)} <MessageText source={"m"} /></span>
              <Button
                variant="outline"
                size="sm"
                className="min-h-[40px] min-w-[40px]"
                aria-label="Increase step length"
                onClick={() => setStepLengthMeters(prefs.stepLengthMeters + 0.05)}
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-ink-secondary"><MessageText source={"Sensitivity"} /></span>
            <div className="inline-flex rounded-lg border border-subtle bg-elevated p-0.5">
              {(['firm', 'normal', 'light'] as Sensitivity[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSensitivity(s)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs capitalize transition-colors',
                    sensitivity === s ? 'bg-surface text-ink-primary shadow-sm font-medium' : 'text-ink-muted'
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-ink-muted"><MessageText source={"No sensor? Tap manually"} /></span>
            <Button variant="secondary" size="sm" className="min-h-[40px]" onClick={onManualStep}>
              <MessageText source={"+1 step"} /></Button>
          </div>
        </div>
      )}
    </div>
  );
}
