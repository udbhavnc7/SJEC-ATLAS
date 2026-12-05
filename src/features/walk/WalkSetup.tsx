import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Footprints,
  Headphones,
  Info,
  MapPin,
  Mic,
  Play,
  Route,
  ShieldCheck,
} from 'lucide-react';
import type { RouteNode } from '@/types/atlas';
import type { ComputedRoute, RoutePreference } from '@/types/navigation';
import { MessageText, useLocale } from '@/ui-v2/i18n';

interface ResumeWalkSummary {
  destinationLabel: string;
  onResume: () => void;
}

interface Props {
  nodes: RouteNode[];
  route: ComputedRoute | null;
  originId: string;
  destinationId: string;
  preference: RoutePreference;
  hasCoveredEdges: boolean;
  voiceEnabled: boolean;
  resume?: ResumeWalkSummary;
  notice?: string;
  onChangeOrigin: (nodeId: string) => void;
  onChangeDestination: (nodeId: string) => void;
  onChangePreference: (preference: RoutePreference) => void;
  onSwap: () => void;
  onStart: () => void;
  onClose: () => void;
}

const PREFERENCES: Array<{ value: RoutePreference; label: string }> = [
  { value: 'fastest', label: 'Fastest' },
  { value: 'avoid_stairs', label: 'Avoid stairs' },
  { value: 'avoid_lifts', label: 'Avoid lifts' },
  { value: 'covered', label: 'Covered' },
];

export function WalkSetup({
  nodes,
  route,
  originId,
  destinationId,
  preference,
  hasCoveredEdges,
  voiceEnabled,
  resume,
  notice,
  onChangeOrigin,
  onChangeDestination,
  onChangePreference,
  onSwap,
  onStart,
  onClose,
}: Props) {
  const { translate } = useLocale();
  const [showTips, setShowTips] = useState(false);
  const sortedNodes = useMemo(
    () => [...nodes].sort((a, b) => a.label.localeCompare(b.label)),
    [nodes]
  );
  const originNode = nodes.find((node) => node.id === originId);
  const destinationNode = nodes.find((node) => node.id === destinationId);

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-canvas text-ink-primary">
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col px-4 pb-8 pt-4 sm:px-6">
        <header className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-subtle bg-surface text-ink-secondary shadow-sm transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent"
            aria-label={translate('Leave walk companion')}
          >
            <MapPin className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-atlas-accent">
              <MessageText source="Talk and walk" />
            </p>
            <h1 className="text-xl font-bold leading-tight">
              <MessageText source="Walk with me" />
            </h1>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-atlas-accent/10 px-2.5 py-1 text-[11px] font-semibold text-atlas-accent">
            <Footprints className="h-3.5 w-3.5" aria-hidden="true" />
            <MessageText source="Guided walking" />
          </span>
        </header>

        {notice && (
          <p role="status" className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:text-amber-100">
            {notice}
          </p>
        )}

        {resume && (
          <section className="mt-4 rounded-2xl border border-atlas-accent/30 bg-atlas-accent/5 p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-atlas-accent text-white">
                <Play className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold"><MessageText source="Resume last walk" /></p>
                <p className="mt-0.5 truncate text-xs text-ink-secondary">{resume.destinationLabel}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={resume.onResume}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-atlas-accent px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <MessageText source="Resume walk" />
            </button>
          </section>
        )}

        <section className="mt-4 rounded-2xl border border-subtle bg-surface p-4 shadow-sm" aria-labelledby="walk-route-heading">
          <div className="flex items-center justify-between gap-2">
            <h2 id="walk-route-heading" className="inline-flex items-center gap-2 text-sm font-bold">
              <Route className="h-4 w-4 text-atlas-accent" aria-hidden="true" />
              <MessageText source="Choose a route" />
            </h2>
            <button
              type="button"
              onClick={() => setShowTips((value) => !value)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-subtle px-2.5 text-[11px] font-medium text-ink-secondary hover:bg-elevated"
              aria-expanded={showTips}
            >
              <Info className="h-3.5 w-3.5" aria-hidden="true" />
              <MessageText source="How it works" />
            </button>
          </div>

          {showTips && (
            <div className="mt-3 space-y-2 rounded-xl bg-elevated/60 p-3 text-xs leading-relaxed text-ink-secondary">
              <p className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-atlas-confirmed" aria-hidden="true" />
                <span><MessageText source="ATLAS speaks one instruction at a time and waits for you to confirm turns, stairs and doors." /></span>
              </p>
              <p className="flex gap-2">
                <Headphones className="mt-0.5 h-3.5 w-3.5 shrink-0 text-atlas-accent" aria-hidden="true" />
                <span><MessageText source="Use earphones in noisy areas. Hands-free keeps the microphone ready after each instruction; there is no always-on wake word." /></span>
              </p>
              <p className="flex gap-2">
                <Mic className="mt-0.5 h-3.5 w-3.5 shrink-0 text-atlas-accent" aria-hidden="true" />
                <span>
                  <MessageText source="Voice input uses your browser's speech service. Every voice action also has a touch control." />
                  {!voiceEnabled && <MessageText source=" Voice is turned off in this build, so touch controls are used." />}
                </span>
              </p>
            </div>
          )}

          <div className="mt-3 space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-ink-muted" htmlFor="walk-origin">
              <MessageText source="From" />
            </label>
            <select
              id="walk-origin"
              value={originId}
              onChange={(event) => onChangeOrigin(event.target.value)}
              className="min-h-12 w-full rounded-xl border border-subtle bg-elevated px-3 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-atlas-accent"
            >
              {sortedNodes.map((node) => (
                <option key={node.id} value={node.id}>{node.label}</option>
              ))}
            </select>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={onSwap}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-subtle bg-surface px-3 text-[11px] font-medium text-ink-secondary hover:bg-elevated"
                aria-label={translate('Swap start and destination')}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                <MessageText source="Swap" />
              </button>
            </div>

            <label className="block text-[11px] font-semibold uppercase tracking-wide text-ink-muted" htmlFor="walk-destination">
              <MessageText source="To" />
            </label>
            <select
              id="walk-destination"
              value={destinationId}
              onChange={(event) => onChangeDestination(event.target.value)}
              className="min-h-12 w-full rounded-xl border border-subtle bg-elevated px-3 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-atlas-accent"
            >
              {sortedNodes.map((node) => (
                <option key={node.id} value={node.id}>{node.label}</option>
              ))}
            </select>
          </div>

          <fieldset className="mt-4">
            <legend className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              <MessageText source="Route preference" />
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {PREFERENCES.map((item) => {
                const disabled = item.value === 'covered' && !hasCoveredEdges;
                const selected = preference === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    disabled={disabled}
                    aria-pressed={selected}
                    onClick={() => onChangePreference(item.value)}
                    className={[
                      'min-h-10 rounded-full border px-3 text-xs font-semibold transition-colors',
                      selected
                        ? 'border-atlas-accent bg-atlas-accent text-white'
                        : 'border-subtle bg-surface text-ink-secondary hover:bg-elevated',
                      disabled ? 'cursor-not-allowed opacity-45' : '',
                    ].join(' ')}
                  >
                    {translate(item.label)}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </section>

        <section className="mt-4 rounded-2xl border border-subtle bg-surface p-4 shadow-sm" aria-live="polite">
          {route?.status === 'ok' ? (
            <>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-3xl font-bold tabular-nums">{route.totalDistanceMeters} <span className="text-base font-semibold text-ink-muted"><MessageText source="m" /></span></p>
                  <p className="mt-1 text-xs text-ink-muted">
                    <MessageText source="About {minutes} min walk · {steps} instructions" params={{ minutes: route.estimatedWalkMinutes ?? '-', steps: route.steps.length }} />
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <MessageText source="Verified route" />
                </span>
              </div>
              <p className="mt-3 truncate text-xs text-ink-secondary">
                {originNode?.label ?? originId} <span aria-hidden="true">→</span> {destinationNode?.label ?? destinationId}
              </p>
              {route.hasUnverifiedSegments && (
                <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-900 dark:text-amber-100">
                  <MessageText source="Some parts of this route still need an on-campus survey. Check campus signs as you walk." />
                </p>
              )}
              <button
                type="button"
                onClick={onStart}
                className="mt-4 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-atlas-accent px-5 text-base font-bold text-white shadow-lg shadow-atlas-accent/20 transition-transform active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent focus-visible:ring-offset-2"
              >
                <Footprints className="h-5 w-5" aria-hidden="true" />
                <MessageText source="Start walking" />
              </button>
            </>
          ) : route?.status === 'same_node' ? (
            <p className="text-sm text-ink-secondary"><MessageText source="You are already at this location. Pick a different start or destination." /></p>
          ) : route?.status === 'no_verified_path' ? (
            <p className="text-sm text-ink-secondary"><MessageText source="No connected mapped route is available for this pair yet. Nothing has been guessed." /></p>
          ) : (
            <p className="text-sm text-ink-muted"><MessageText source="Checking the mapped route…" /></p>
          )}
        </section>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-ink-muted">
          <MessageText source="Positions stay on this device. A walk resumes after a refresh until you end it." />
        </p>
      </div>
    </div>
  );
}
