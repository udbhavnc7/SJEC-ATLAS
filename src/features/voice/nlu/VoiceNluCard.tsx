import { ArrowRight, Flag, MapPin, Navigation, X } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { localizeRouteMessage } from '@/engines/routing/localizer';
import {
  dedupeByRouteNode,
  getVoiceTouchChips,
  type DialogueAction,
  type DialogueState,
  type DisambiguationSlot,
  type VoiceLexiconEntry,
} from '@/engines/voice/nlu';
import { MessageText, useLocale } from '@/ui-v2/i18n';

interface Props {
  state: DialogueState;
  actions: DialogueAction[];
  reported: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onSelectCandidate: (entryId: string) => void;
  onSelectSlot: (slot: DisambiguationSlot, entry: VoiceLexiconEntry) => void;
  onReport: () => void;
  onDismiss: () => void;
}

/**
 * Stateless confirmation / disambiguation card for the NLU dialogue.
 *
 * It only renders canonical labels that the dialogue already resolved. A route
 * is started by the page when the dialogue emits its `navigate` action, never by
 * guessing from a loose transcript.
 */
export function VoiceNluCard({
  state,
  actions,
  reported,
  onConfirm,
  onCancel,
  onSelectCandidate,
  onSelectSlot,
  onReport,
  onDismiss,
}: Props) {
  const { translate } = useLocale();
  const confirm = actions.find((action) => action.type === 'confirm');
  const disambiguate = actions.find((action) => action.type === 'disambiguate');
  const ask = actions.find((action) => action.type === 'ask_origin' || action.type === 'ask_destination');
  const prompt = state.prompt
    ? localizeRouteMessage(state.prompt.key, state.language, state.prompt.params) ?? state.prompt.fallback
    : undefined;

  if (!confirm && !disambiguate && !ask) return null;

  const candidates = disambiguate ? dedupeByRouteNode(disambiguate.candidates).slice(0, 6) : [];
  const slot: DisambiguationSlot = ask
    ? ask.type === 'ask_origin'
      ? 'origin'
      : 'destination'
    : disambiguate?.slot ?? 'destination';
  const touchChips = ask
    ? getVoiceTouchChips().filter((entry): entry is VoiceLexiconEntry & { routeNodeId: string } =>
        Boolean(entry.routeNodeId)
      )
    : [];

  return (
    <section
      aria-live="polite"
      aria-label={translate('Directions')}
      className="rounded-xl border border-atlas-accent/30 bg-surface p-4 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-atlas-accent/10">
            <Navigation className="h-4 w-4 text-atlas-accent" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-semibold text-ink-primary">
            <MessageText source="Directions" />
          </h2>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={translate('Dismiss')}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink-primary"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {prompt && (
        <p dir="auto" className="mt-2 text-sm leading-relaxed text-ink-secondary">
          {prompt}
        </p>
      )}

      {confirm && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-elevated/60 px-3 py-2 text-sm text-ink-secondary">
            <MapPin className="h-4 w-4 shrink-0 text-atlas-accent" aria-hidden="true" />
            <span dir="auto" className="font-medium text-ink-primary">{confirm.fromLabel}</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
            <span dir="auto" className="font-medium text-ink-primary">{confirm.toLabel}</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={onConfirm} className="min-h-[44px]">
              <Navigation className="h-4 w-4" aria-hidden="true" />
              <MessageText source="Start Navigation" />
            </Button>
            <Button variant="outline" onClick={onCancel} className="min-h-[44px]">
              <MessageText source="Cancel" />
            </Button>
          </div>
        </>
      )}

      {disambiguate && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2" role="group" aria-label={prompt}>
          {candidates.map((candidate) => (
            <button
              key={candidate.entry.id}
              type="button"
              onClick={() => onSelectCandidate(candidate.entry.id)}
              className="min-h-[48px] rounded-lg border border-subtle bg-elevated/50 px-3 py-2 text-left text-sm font-medium text-ink-primary transition-colors hover:border-atlas-accent/50 hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent/50"
            >
              <span dir="auto">{candidate.entry.label}</span>
            </button>
          ))}
        </div>
      )}

      {ask && (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label={prompt}>
            {touchChips.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => onSelectSlot(slot, entry)}
                className="min-h-[44px] rounded-full border border-subtle bg-elevated/60 px-3.5 py-2 text-sm font-medium text-ink-primary transition-colors hover:border-atlas-accent/50 hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent/50"
              >
                <span dir="auto">{entry.label}</span>
              </button>
            ))}
          </div>
          <Button variant="outline" onClick={onCancel} className="min-h-[44px]">
            <MessageText source="Cancel" />
          </Button>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-subtle pt-2">
        <button
          type="button"
          onClick={onReport}
          disabled={reported}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1.5 text-xs text-ink-muted hover:text-ink-primary disabled:opacity-70"
        >
          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
          {reported ? <MessageText source="Saved on this device" /> : <MessageText source="Report a wrong phrase" />}
        </button>
        <span className="text-[11px] uppercase tracking-wide text-ink-muted" aria-hidden="true">
          {state.language}
        </span>
      </div>
    </section>
  );
}
