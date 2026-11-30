import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Clock, Flag, Search as SearchIcon, Trash2, X } from 'lucide-react';
import { dataService } from '@/services/dataService';
import { runUniversalSearch, type SearchIndexInput } from '@/engines/search/searchEngine';
import type { SearchEntityFilter } from '@/types/search';
import type { PlaceCategory, SearchAlias } from '@/types/atlas';
import { SearchBar } from '@/components/search/SearchBar';
import { NeedTagChips } from '@/components/search/NeedTagChips';
import { SearchResults } from '@/components/search/SearchResults';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/common/Button';
import { useRecentSearches } from '@/hooks/useRecentSearches';
import { cn } from '@/lib/utils';
import { MessageText, useLocale } from '@/ui-v2/i18n';
import { getLocalizedPlaceAliases, getLocalizedPlaceName } from '@/ui-v2/i18n/placeLocalization';
import type { VoiceLanguageCode } from '@/engines/voice/languageRegistry';
import {
  answerConfirmation,
  applyNluResult,
  createDialogueState,
  resetDialogue,
  selectDialogueCandidate,
  setDialogueNode,
  type DialogueAction,
  type DialogueState,
  type DialogueTurn,
  type DisambiguationSlot,
  type NluResult,
  type VoiceLexiconEntry,
} from '@/engines/voice/nlu';
import { serializeMapDirectionsUrl } from '@/engines/mapping/urlState';
import { recordWrongPhrase } from '@/features/voice/nlu/wrongPhraseLog';
import { VoiceNluCard } from '@/features/voice/nlu/VoiceNluCard';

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
  const { locale, setLocale } = useLocale();
  const routerNavigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [queryText, setQueryText] = useState(initialQuery);
  const [activeFilter, setActiveFilter] = useState<FilterPillKey>('all');
  const [index, setIndex] = useState<SearchIndexInput | null>(null);
  const { recentSearches, addSearch, removeSearch, clearSearches } = useRecentSearches();
  const voiceLanguage = locale as VoiceLanguageCode;
  const [voiceDialogue, setVoiceDialogue] = useState<DialogueState>(() => createDialogueState(voiceLanguage));
  const [voiceActions, setVoiceActions] = useState<DialogueAction[]>([]);
  const [voiceResult, setVoiceResult] = useState<NluResult | null>(null);
  const [voiceReported, setVoiceReported] = useState(false);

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
      const localizedPlaces = places.map((place) => ({ ...place, name: getLocalizedPlaceName(place, locale) }));
      const localizedAliases: SearchAlias[] = places.flatMap((place) => {
        const name = getLocalizedPlaceName(place, locale);
        const aliasesForLocale = getLocalizedPlaceAliases(place, locale);
        const values = [...(name !== place.name ? [name] : []), ...aliasesForLocale];
        return values.length ? [{
          id: `locale-${locale}-${place.id}`,
          entityType: 'place' as const,
          entityId: place.id,
          aliases: values,
          needTags: [],
        }] : [];
      });
      setIndex({ places: localizedPlaces, buildings, floors, rooms, departments, staff, aliases: [...aliases, ...localizedAliases] });
    });
  }, [locale]);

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

  const applyVoiceTurn = (turn: DialogueTurn) => {
    setVoiceDialogue(turn.state);
    setVoiceActions(turn.actions);
    const routeAction = turn.actions.find((action) => action.type === 'navigate');
    if (routeAction) {
      setVoiceActions([]);
      routerNavigate(
        serializeMapDirectionsUrl({
          fromNodeId: routeAction.fromNodeId,
          toNodeId: routeAction.toNodeId,
        })
      );
    }
    const languageAction = turn.actions.find((action) => action.type === 'change_language');
    if (languageAction) setLocale(languageAction.language);
  };

  const clearVoiceResult = () => {
    setVoiceActions([]);
    setVoiceResult(null);
    setVoiceReported(false);
    setVoiceDialogue((current) => resetDialogue(voiceLanguage, current));
  };

  const handleVoiceNlu = (result: NluResult) => {
    setVoiceResult(result);
    setVoiceReported(false);
    if (result.intent === 'place_info' || result.intent === 'find_nearest') {
      // Search results remain the place-details/nearest surface; do not route.
      setVoiceActions([]);
      return;
    }
    applyVoiceTurn(applyNluResult(voiceDialogue, result));
  };

  const handleVoiceConfirm = () => {
    applyVoiceTurn(answerConfirmation(voiceDialogue, true));
    setVoiceResult(null);
    setVoiceReported(false);
  };

  const handleVoiceCancel = () => {
    applyVoiceTurn(answerConfirmation(voiceDialogue, false));
    setVoiceResult(null);
    setVoiceReported(false);
  };

  const handleVoiceCandidate = (entryId: string) => {
    applyVoiceTurn(selectDialogueCandidate(voiceDialogue, entryId));
  };

  const handleVoiceSlot = (slot: DisambiguationSlot, entry: VoiceLexiconEntry) => {
    if (!entry.routeNodeId) return;
    applyVoiceTurn(
      setDialogueNode(voiceDialogue, slot, {
        entryId: entry.id,
        nodeId: entry.routeNodeId,
        label: entry.label,
      })
    );
  };

  const handleVoiceReport = () => {
    if (!voiceResult) return;
    const saved = recordWrongPhrase({
      transcript: voiceResult.transcript,
      normalized: voiceResult.normalized,
      language: voiceResult.language,
      intent: voiceResult.intent,
      confidence: voiceResult.confidence,
    });
    if (saved) setVoiceReported(true);
  };

  const voiceCardVisible = voiceActions.some(
    (action) =>
      action.type === 'confirm' ||
      action.type === 'disambiguate' ||
      action.type === 'ask_origin' ||
      action.type === 'ask_destination'
  );
  const voiceNoticeVisible =
    Boolean(voiceResult) &&
    !voiceCardVisible &&
    (voiceResult?.intent === 'unknown' || voiceResult?.band === 'low');

  return (
    <div className="mx-auto max-w-2xl p-4 space-y-5">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-ink-primary"><MessageText source={"Search SJEC"} /></h1>
        <p className="text-xs text-ink-muted">
          <MessageText source={"Try room numbers (&ldquo;3502&rdquo;), abbreviations (&ldquo;CSE&rdquo;, &ldquo;AB3&rdquo;), or needs (&ldquo;printing&rdquo;, &ldquo;lunch&rdquo;)."} /></p>
      </div>

      <SearchBar
        value={queryText}
        voiceLanguage={locale as VoiceLanguageCode}
        onChange={handleQueryChange}
        onVoiceTranscript={setQueryText}
        onVoiceNlu={handleVoiceNlu}
        onSubmit={(source) => {
          if (source === 'typed' && queryText.trim()) addSearch(queryText);
        }}
        autoFocus
      />

      {(voiceCardVisible || voiceNoticeVisible) && (
        <div className="space-y-2">
          {voiceCardVisible && (
            <VoiceNluCard
              state={voiceDialogue}
              actions={voiceActions}
              reported={voiceReported}
              onConfirm={handleVoiceConfirm}
              onCancel={handleVoiceCancel}
              onSelectCandidate={handleVoiceCandidate}
              onSelectSlot={handleVoiceSlot}
              onReport={handleVoiceReport}
              onDismiss={clearVoiceResult}
            />
          )}
          {voiceNoticeVisible && voiceResult && (
            <div
              role="status"
              className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-subtle bg-elevated/50 px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink-secondary">
                  <MessageText source="Use voice search" />
                </p>
                <p dir="auto" className="truncate text-sm text-ink-primary" title={voiceResult.transcript}>
                  {voiceResult.transcript}
                </p>
              </div>
              <button
                type="button"
                onClick={handleVoiceReport}
                disabled={voiceReported}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-1.5 text-xs text-ink-muted hover:text-ink-primary disabled:opacity-70"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                {voiceReported ? <MessageText source="Saved on this device" /> : <MessageText source="Report a wrong phrase" />}
              </button>
            </div>
          )}
        </div>
      )}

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
        <div className="space-y-2" aria-label="Loading search index">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-16 rounded-card skeleton-shimmer" />
          ))}
        </div>
      ) : !queryText.trim() ? (
        <div className="space-y-6">
          {/* Search by need chips */}
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              <MessageText source={"Quick Needs"} /></h2>
            <NeedTagChips onSelectQuery={handleSelectSuggestion} />
          </section>

          {/* Recent searches */}
          {recentSearches.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  <MessageText source={"Recent Searches"} /></h2>
                <Button variant="ghost" size="sm" onClick={clearSearches}>
                  <Trash2 className="h-3.5 w-3.5" /> <MessageText source={"Clear"} /></Button>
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
              <MessageText source={"Search all types"} /></Button>
          )}
        </EmptyState>
      ) : (
        <section className="space-y-2.5">
          <p className="text-xs text-ink-muted">
            {results.length} <MessageText source={"result"} />{results.length === 1 ? '' : 's'}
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
