import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark as BookmarkIcon, Clock, Navigation, Trash2, X } from 'lucide-react';
import { dataService } from '@/services/dataService';
import type { CampusPlace } from '@/types/atlas';
import { EmptyState } from '@/components/common/EmptyState';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { Button } from '@/components/common/Button';
import { useSavedPlaces } from '@/hooks/useSavedPlaces';
import { cn } from '@/lib/utils';
import { serializeMapDirectionsUrl } from '@/engines/mapping/urlState';
import { MessageText } from '@/ui-v2/i18n';

type Tab = 'saved' | 'recent';

export default function Saved() {
  const navigate = useNavigate();
  const { saved, recent, removeSaved, clearRecent } = useSavedPlaces();
  const [tab, setTab] = useState<Tab>('saved');
  const [allPlaces, setAllPlaces] = useState<CampusPlace[]>([]);

  useEffect(() => {
    dataService.getPlaces().then(setAllPlaces);
  }, []);

  const list = tab === 'saved' ? saved : recent;
  const places = list
    .map((id) => allPlaces.find((p) => p.id === id))
    .filter((p): p is CampusPlace => !!p);

  return (
    <div className="mx-auto max-w-2xl p-4 space-y-4">
      <h1 className="text-xl font-bold text-ink-primary"><MessageText source={"Saved & Recent"} /></h1>

      <div className="flex gap-2">
        {(['saved', 'recent'] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-4 min-h-[44px] text-sm font-medium transition-colors',
              tab === t
                ? 'bg-atlas-accent text-white'
                : 'bg-elevated text-ink-secondary border border-subtle hover:bg-surface'
            )}
          >
            {t === 'saved' ? (
              <>
                <BookmarkIcon className="h-4 w-4" /> <MessageText source={"Saved ("} />{saved.length})
              </>
            ) : (
              <>
                <Clock className="h-4 w-4" /> <MessageText source={"Recent ("} />{recent.length})
              </>
            )}
          </button>
        ))}
      </div>

      {places.length === 0 ? (
        <EmptyState
          icon={tab === 'saved' ? BookmarkIcon : Clock}
          title={tab === 'saved' ? 'No saved places' : 'No recent views'}
          description={
            tab === 'saved'
              ? 'Tap the bookmark icon on any place to save it here for quick access.'
              : 'Places you view will appear here automatically.'
          }
        >
          <Button variant="outline" size="sm" onClick={() => navigate('/')}>
            <MessageText source={"Explore Campus"} /></Button>
        </EmptyState>
      ) : (
        <>
          {tab === 'recent' && (
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" onClick={clearRecent}>
                <Trash2 className="h-3.5 w-3.5" /> <MessageText source={"Clear recent"} /></Button>
            </div>
          )}
          <div className="flex flex-col gap-2">
            {places.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-2 rounded-card border border-subtle bg-surface p-3"
              >
                <Link to={`/place/${p.id}`} className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium text-ink-primary truncate">{p.name}</span>
                    <VerificationBadge status={p.verification.status} compact />
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted truncate">
                    {p.landmarkNote ?? p.shortDescription ?? p.category}
                  </p>
                </Link>

                {p.routeNodeId && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0 min-h-[44px]"
                    aria-label={`Directions to ${p.name}`}
                    onClick={() => navigate(serializeMapDirectionsUrl({ toNodeId: p.routeNodeId! }))}
                  >
                    <Navigation className="h-4 w-4" />
                    <span className="hidden sm:inline"><MessageText source={"Directions"} /></span>
                  </Button>
                )}

                {tab === 'saved' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0 min-h-[44px] min-w-[44px] px-2"
                    aria-label={`Remove ${p.name} from saved`}
                    onClick={() => removeSaved(p.id)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
