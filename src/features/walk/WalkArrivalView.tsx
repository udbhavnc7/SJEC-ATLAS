import { Bookmark, BookmarkCheck, CheckCircle2, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MessageText } from '@/ui-v2/i18n';
import type { ArrivalSummary } from './walkLandmarks';

interface Props {
  summary: ArrivalSummary;
  isSaved: boolean;
  onToggleSave?: () => void;
  onDone: () => void;
}

export function WalkArrivalView({ summary, isSaved, onToggleSave, onDone }: Props) {
  const sideText =
    summary.entranceSide === 'left'
      ? 'The entrance is on your left.'
      : summary.entranceSide === 'right'
        ? 'The entrance is on your right.'
        : summary.entranceSide === 'ahead'
          ? 'The entrance is straight ahead.'
          : null;

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-canvas text-ink-primary">
      <div className="mx-auto flex min-h-full w-full max-w-xl flex-col justify-between px-4 py-8 sm:px-6">
        <div className="my-auto space-y-6 rounded-3xl border border-emerald-500/30 bg-surface p-6 text-center shadow-lg">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300">
              <MessageText source="Arrived" />
            </p>
            <h1 className="text-2xl font-bold leading-snug text-ink-primary">
              <MessageText source="You have reached {place}." params={{ place: summary.destinationLabel }} />
            </h1>
            {sideText && (
              <p className="text-sm text-ink-secondary">
                <MessageText source={sideText} />
              </p>
            )}
          </div>

          <div className="space-y-3 pt-2">
            {summary.place && (
              <Link
                to={`/place/${encodeURIComponent(summary.place.id)}`}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-subtle bg-elevated px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface"
              >
                <ExternalLink className="h-4 w-4 text-atlas-accent" aria-hidden="true" />
                <MessageText source="View place details" />
              </Link>
            )}

            {summary.place && onToggleSave && (
              <button
                type="button"
                onClick={onToggleSave}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-subtle bg-surface px-4 text-sm font-semibold text-ink-primary transition-colors hover:bg-elevated"
              >
                {isSaved ? (
                  <BookmarkCheck className="h-4 w-4 text-atlas-accent" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                )}
                <MessageText source={isSaved ? 'Saved to places' : 'Save this place'} />
              </button>
            )}

            <button
              type="button"
              onClick={onDone}
              className="inline-flex min-h-14 w-full items-center justify-center rounded-2xl bg-atlas-accent px-5 text-base font-bold text-white shadow-lg shadow-atlas-accent/20 transition-opacity hover:opacity-90"
            >
              <MessageText source="Done" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
