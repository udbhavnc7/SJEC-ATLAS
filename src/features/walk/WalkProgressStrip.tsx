import { Check } from 'lucide-react';
import type { RouteStep } from '@/types/navigation';
import { MessageText, useLocale } from '@/ui-v2/i18n';
import {
  walkDistanceRemainingMeters,
  walkProgressPercent,
  walkStepNumber,
  type WalkSession,
} from './walkSession';

interface Props {
  session: WalkSession;
  steps: readonly RouteStep[];
}

export function WalkProgressStrip({ session, steps }: Props) {
  const { translate } = useLocale();
  const percent = walkProgressPercent(session);
  const remaining = walkDistanceRemainingMeters(steps, session);
  const stepNumber = walkStepNumber(session);

  return (
    <section
      aria-label={translate('Walk progress')}
      className="rounded-2xl border border-subtle bg-surface/95 p-4 shadow-sm"
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold text-ink-primary">
          <MessageText source="Step {step} of {total}" params={{ step: stepNumber, total: session.totalSteps }} />
        </p>
        <p className="text-xs font-medium tabular-nums text-ink-muted">
          {remaining > 0
            ? <MessageText source="{distance} m remaining" params={{ distance: remaining }} />
            : <MessageText source="Final step" />}
        </p>
      </div>

      <div
        className="mt-3 flex h-2.5 gap-1 overflow-hidden rounded-full"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={translate('{percent}% of the route complete', { percent })}
      >
        {steps.map((step, index) => {
          const complete = index < session.currentStepIndex || session.status === 'arrived';
          const current = index === session.currentStepIndex && session.status !== 'arrived';
          return (
            <span
              key={`${step.index}-${step.fromNodeId}-${step.toNodeId}`}
              aria-hidden="true"
              className={[
                'h-full flex-1 rounded-full transition-colors duration-200',
                complete ? 'bg-atlas-accent' : current ? 'bg-atlas-accent/55' : 'bg-elevated',
                current ? 'ring-1 ring-atlas-accent/50 ring-offset-1 ring-offset-surface' : '',
              ].join(' ')}
            />
          );
        })}
      </div>

      <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-ink-muted">
        <span className="inline-flex items-center gap-1">
          <Check className="h-3 w-3 text-atlas-confirmed" aria-hidden="true" />
          <MessageText source="{percent}% complete" params={{ percent }} />
        </span>
        <span className="inline-flex items-center gap-1" aria-hidden="true">
          {steps.map((step, index) => {
            const complete = index < session.currentStepIndex;
            const current = index === session.currentStepIndex;
            return (
              <span
                key={`dot-${step.index}-${step.fromNodeId}`}
                className={[
                  'h-1.5 w-1.5 rounded-full',
                  complete ? 'bg-atlas-confirmed' : current ? 'bg-atlas-accent' : 'bg-subtle',
                ].join(' ')}
              />
            );
          })}
        </span>
      </div>
    </section>
  );
}
