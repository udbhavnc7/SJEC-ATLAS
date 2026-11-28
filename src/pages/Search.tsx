import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clock, Search as SearchIcon, Trash2, X } from 'lucide-react';
import { dataService } from '@/services/dataService';
import { runUniversalSearch, type SearchIndexInput } from '@/engines/search/searchEngine';
import type { SearchEntityFilter } from '@/types/search';
import type { PlaceCategory } from '@/types/atlas';
import { SearchBar } from '@/components/search/SearchBar';
import { NeedTagChips } from '@/components/search/NeedTagChips';
import { SearchResults } from '@/components/search/SearchResults';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/common/Button';
import { useRecentSearches } from '@/hooks/useRecentSearches';
import { cn } from '@/lib/utils';

type FilterPillKey = 'all' | 'building' | 'room' | 'shops_food' | 'department' | 'staff' | 'facilities';

interface FilterPill {
  key: FilterPillKey;
  label: string;
  entityFilter: SearchEntityFilter;
  categoryFilter?: PlaceCategory[];
}

const filterPills: FilterPill[] = [
  { key: 'all', label: 'All', entityFilter: 'all' },
  { key: 'building', label: 'Buildings', entityFilter: 'building' },
  { key: 'room', label: 'Rooms', entityFilter: 'room' },
  { key: 'shops_food', label: 'Shops & Food', entityFilter: 'place', categoryFilter: ['food', 'shop'] },
  { key: 'department', label: 'Departments', entityFilter: 'department' },
  { key: 'staff', label: 'Staff', entityFilter: 'staff' },
  { key: 'facilities', label: 'Facilities', entityFilter: 'place', categoryFilter: ['facility', 'hall', 'lab', 'admin'] },
];

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [queryText, setQueryText] = useState(initialQuery);
  const [activeFilter, setActiveFilter] = useState<FilterPillKey>('all');
  const [index, setIndex] = useState<SearchIndexInput | null>(null);
  const { recentSearches, addSearch, removeSearch, clearSearches } = useRecentSearches();

  useEffect(() => {
    Promise.all([
      dataService.getPlaces(),
      dataService.getBuildings(),
      dataService.getAllFloors(),
      dataService.getAllRooms(),
      dataService.getDepartments(),
      dataService.getAllPublicStaff(),
      dataService.getSearchAliases(),
    ]).then(([places, buildings, floors, rooms, departments, staff, aliases]) => {
      setIndex({ places, buildings, floors, rooms, departments, staff, aliases });
    });
  }, []);

  const handleQueryChange = (val: string) => {
    setQueryText(val);
    if (val.trim()) {
      setSearchParams({ q: val }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const currentPill = filterPills.find((p) => p.key === activeFilter) ?? filterPills[0];

  const results = useMemo(() => {
    if (!index || !queryText.trim()) return [];
    return runUniversalSearch(index, {
      text: queryText,
      entityFilter: currentPill.entityFilter,
      categoryFilter: currentPill.categoryFilter,
      limit: 25,
    });
  }, [index, queryText, currentPill]);

  const handleSelectSuggestion = (q: string) => {
    handleQueryChange(q);
    addSearch(q);
  };

  return (
    <div className="mx-auto max-w-2xl p-4 space-y-5">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-ink-primary">Search SJEC</h1>
        <p className="text-xs text-ink-muted">
          Try room numbers (&ldquo;3502&rdquo;), abbreviations (&ldquo;CSE&rdquo;, &ldquo;AB3&rdquo;), or needs (&ldquo;printing&rdquo;, &ldquo;lunch&rdquo;).
        </p>
      </div>

      <SearchBar
        value={queryText}
        onChange={handleQueryChange}
        onSubmit={() => {
          if (queryText.trim()) addSearch(queryText);
        }}
        autoFocus
      />

      {/* Entity filter pills */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide" role="group" aria-label="Filter search results">
        {filterPills.map((pill) => {
          const active = activeFilter === pill.key;
          return (
            <button
              key={pill.key}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveFilter(pill.key)}
              className={cn(
                'shrink-0 min-h-[44px] rounded-full px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap',
                active
                  ? 'bg-atlas-accent text-white shadow-sm'
                  : 'bg-elevated text-ink-secondary border border-subtle hover:bg-surface'
              )}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {!index ? (
        <div className="space-y-2 animate-pulse" aria-label="Loading search index">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-16 rounded-card bg-elevated" />
          ))}
        </div>
      ) : !queryText.trim() ? (
        <div className="space-y-6">
          {/* Search by need chips */}
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Quick Needs
            </h2>
            <NeedTagChips onSelectQuery={handleSelectSuggestion} />
          </section>

          {/* Recent searches */}
          {recentSearches.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Recent Searches
                </h2>
                <Button variant="ghost" size="sm" onClick={clearSearches}>
                  <Trash2 className="h-3.5 w-3.5" /> Clear
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((item) => (
                  <div
                    key={item}
                    className="inline-flex items-center rounded-full border border-subtle bg-surface pl-3 pr-1 min-h-[40px] text-xs text-ink-secondary"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSuggestion(item)}
                      className="inline-flex items-center gap-1.5 pr-1.5 hover:text-ink-primary"
                    >
                      <Clock className="h-3 w-3 text-ink-muted" />
                      {item}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSearch(item)}
                      aria-label={`Remove recent search ${item}`}
                      className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-elevated hover:text-ink-primary"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : results.length === 0 ? (
        <EmptyState
          icon={SearchIcon}
          title="No matches found"
          description={`Nothing matched "${queryText}". Try another keyword, room number, or clear filters.`}
        >
          {activeFilter !== 'all' && (
            <Button variant="outline" size="sm" onClick={() => setActiveFilter('all')}>
              Search all types
            </Button>
          )}
        </EmptyState>
      ) : (
        <section className="space-y-2.5">
          <p className="text-xs text-ink-muted">
            {results.length} result{results.length === 1 ? '' : 's'}
          </p>
          <SearchResults
            results={results}
            onSelectResult={() => {
              if (queryText.trim()) addSearch(queryText);
            }}
          />
        </section>
      )}
    </div>
  );
}
