import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, ChevronUp, Footprints, Play, ShieldAlert, ArrowRight, Building2, Layers } from 'lucide-react';
import { isFeatureEnabled } from '@/config/flags';
import type { ComputedRoute } from '@/types/navigation';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { MessageText, useLocale } from '@/ui-v2/i18n';
import { translateRouteInstruction } from '@/engines/routing/directionTranslations';
import { formatRouteNumber } from '@/engines/routing/localizer';

interface Props {
  route: ComputedRoute;
  onStartNavigation: () => void;
}

export function RoutePreviewCard({ route, onStartNavigation }: Props) {
  const [stepsExpanded, setStepsExpanded] = useState(true);
  const { locale } = useLocale();
  const location = useLocation();
  const walkModeEnabled = isFeatureEnabled('walk_mode', location.search);
  const walkParams = new URLSearchParams({
    from: route.originNodeId,
    to: route.destinationNodeId,
    mode: route.preference,
  });
  for (const flag of new URLSearchParams(location.search).getAll('flags')) {
    walkParams.append('flags', flag);
  }
  const walkHref = `/walk?${walkParams.toString()}`;

  if (route.status === 'same_node') {
    return (
      <Card>
        <EmptyState
          title="You are already at this location"
          description="Pick a different origin or destination to view walking directions."
          className="py-8"
        />
      </Card>
    );
  }

  if (route.status === 'no_verified_path') {
    return (
      <Card>
        <EmptyState
          icon={ShieldAlert}
          title="No verified path available"
          description="No connected route exists under the selected constraint. Try switching preference (e.g., Fastest)."
          className="py-8"
        />
      </Card>
    );
  }

  const outdoorSteps = route.steps.filter((s) => s.environment === 'outdoor').length;
  const indoorSteps = route.steps.filter((s) => s.environment === 'indoor').length;
  const floorTransitions = route.steps.filter((s) => s.transitionType === 'floor_change').length;
  const buildingEnters = route.steps.filter((s) => s.transitionType === 'enter_building').length;

  return (
    <Card className="space-y-4">
      {/* Summary Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-bold text-ink-primary">
              {route.totalDistanceMeters} <MessageText source={"m"} /></span>
            {route.estimatedWalkMinutes !== null && (
              <span className="tabular-nums text-sm text-ink-secondary">
                · ~{route.estimatedWalkMinutes} <MessageText source={"min walk"} /></span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {outdoorSteps > 0 && (
              <Badge variant="default" className="tabular-nums">
                <Footprints className="h-3 w-3 mr-1" /> {outdoorSteps} <MessageText source={"outdoor"} /></Badge>
            )}
            {buildingEnters > 0 && (
              <Badge variant="department" className="tabular-nums">
                <Building2 className="h-3 w-3 mr-1" /> <MessageText source={"Enter building"} /></Badge>
            )}
            {floorTransitions > 0 && (
              <Badge variant="lab" className="tabular-nums">
                <Layers className="h-3 w-3 mr-1" /> {floorTransitions} <MessageText source={"floor change"} /></Badge>
            )}
            {indoorSteps > 0 && (
              <Badge variant="default" className="tabular-nums">
                {indoorSteps} <MessageText source={"indoor"} /></Badge>
            )}
            {route.isVerifiedStepFree && <Badge variant="confirmed"><MessageText source={"Verified Step-Free"} /></Badge>}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <Button className="min-h-[46px] flex-1 sm:flex-initial" onClick={onStartNavigation}>
            <Play className="h-4 w-4" /> <MessageText source={"Start Navigation"} /></Button>
          {walkModeEnabled && (
            <Link
              to={walkHref}
              className="inline-flex min-h-[46px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-lg border border-atlas-accent/40 bg-atlas-accent/10 px-4 text-sm font-semibold text-atlas-accent hover:bg-atlas-accent/15"
            >
              <Footprints className="h-4 w-4" aria-hidden="true" />
              <MessageText source="Walk with me" />
            </Link>
          )}
        </div>
      </div>

      {/* Honest Unverified Segment Notice */}
      {route.hasUnverifiedSegments && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50 dark:border-amber-800/60 dark:bg-amber-950/30 p-2.5 text-xs text-amber-800 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <span><MessageText source={"Includes sample/unverified route segments pending physical campus survey. Follow campus signage."} /></span>
        </div>
      )}

      {/* Expandable Step List */}
      <div className="border-t border-subtle pt-3">
        <button
          type="button"
          onClick={() => setStepsExpanded((prev) => !prev)}
          className="flex w-full items-center justify-between text-xs font-semibold text-ink-secondary hover:text-ink-primary min-h-[36px]"
        >
          <span><MessageText source={"Step-by-step directions ("} />{route.steps.length} <MessageText source={"steps)"} /></span>
          {stepsExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {stepsExpanded && (
          <ol className="mt-2 space-y-2">
            {route.steps.map((step) => (
              <li
                key={step.index}
                className="flex items-start gap-2.5 rounded-lg bg-elevated/60 p-2.5 text-xs"
              >
                <span className="tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface border border-subtle font-semibold text-ink-primary">
                  {step.index}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm text-ink-primary">{translateRouteInstruction(step, locale)}</p>
                  {step.maneuver?.confidence === 'low' && <p className="text-[11px] text-amber-700 dark:text-amber-300"><MessageText source={'Connector direction is not fully surveyed. Follow the floor signs.'} /></p>}
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                    {(step.maneuver ? step.maneuver.distanceMeters : step.distanceMeters) ? (
                      <span className="tabular-nums">{formatRouteNumber((step.maneuver ? step.maneuver.distanceMeters : step.distanceMeters)!, locale)} <MessageText source={"m"} /></span>
                    ) : null}
                    <span className="capitalize">{step.environment}</span>
                    {step.transitionType && (
                      <span className="inline-flex items-center gap-0.5 text-atlas-accent font-medium capitalize">
                        <ArrowRight className="h-3 w-3" /> {step.transitionType.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Card>
  );
}
