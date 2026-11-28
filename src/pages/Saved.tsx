import { useEffect, useState } from 'react';
import { Bookmark as BookmarkIcon, Clock, Trash2 } from 'lucide-react';
import { dataService } from '@/services/dataService';
import type { CampusPlace } from '@/types/atlas';
import { EmptyState } from '@/components/common/EmptyState';
import { PlaceCard } from '@/components/places/PlaceCard';
import { Button } from '@/components/common/Button';
import { useSavedPlaces } from '@/hooks/useSavedPlaces';
import { cn } from '@/lib/utils';

type Tab = 'saved' | 'recent';

export default function Saved() {
  const { saved, recent, toggleSave, isSaved, clearRecent } = useSavedPlaces();
  const [tab, setTab] = useState<Tab>('saved');
  const [allPlaces, setAllPlaces] = useState<CampusPlace[]>([]);

  useEffect(() => {
    dataService.getPlaces().then(setAllPlaces);
  }, []);

  const list = tab === 'saved' ? saved : recent;
  const places = list
    .map(id => allPlaces.find(p => p.id === id))
    .filter((p): p is CampusPlace => !!p);

  return (
    <div className="mx-auto max-w-2xl p-4 space-y-4">
      <h1 className="text-xl font-bold text-ink-primary">Saved & Recent</h1>

      <div className="flex gap-2">
        {(['saved', 'recent'] as Tab[]).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              'rounded-full px-4 py-1.5 text-sm font-medium transition-colors capitalize',
              tab === t
                ? 'bg-atlas-accent text-white'
                : 'bg-elevated text-ink-secondary border border-subtle'
            )}
          >
            {t === 'saved' ? <><BookmarkIcon className="inline h-3.5 w-3.5 mr-1" />Saved</> : <><Clock className="inline h-3.5 w-3.5 mr-1" />Recent</>}
          </button>
        ))}
      </div>

      {places.length === 0 ? (
        <EmptyState
          icon={tab === 'saved' ? BookmarkIcon : Clock}
          title={tab === 'saved' ? 'No saved places' : 'No recent views'}
          description={tab === 'saved' ? 'Tap the bookmark icon on any place to save it.' : 'Places you view will appear here.'}
        />
      ) : (
        <>
          {tab === 'recent' && (
            <Button variant="ghost" size="sm" onClick={clearRecent}>
              <Trash2 className="h-3.5 w-3.5" /> Clear recent
            </Button>
          )}
          <div className="flex flex-col gap-2">
            {places.map(p => (
              <PlaceCard
                key={p.id}
                place={p}
                isSaved={isSaved(p.id)}
                onToggleSave={(e) => { e.preventDefault(); toggleSave(p.id); }}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
