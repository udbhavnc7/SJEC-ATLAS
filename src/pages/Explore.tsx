import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  MapPin,
  ChevronUp,
  ChevronDown,
  PanelRightClose,
  PanelRightOpen,
  Building2,
  Navigation,
  CheckCircle2,
  X,
} from 'lucide-react';
import { dataService } from '@/services/dataService';
import type { Building, CampusPlace, PlaceCategory, RouteEdge, RouteNode } from '@/types/atlas';
import { CampusMap } from '@/components/map/CampusMap';
import { CategoryChips } from '@/components/map/CategoryChips';
import { StartPointPickerModal } from '@/components/map/StartPointPickerModal';
import { PlacePreviewCard } from '@/components/places/PlacePreviewCard';
import { PlaceCard } from '@/components/places/PlaceCard';
import { Sheet } from '@/components/common/Sheet';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { useUrlSync } from '@/hooks/useUrlSync';
import { useSavedPlaces } from '@/hooks/useSavedPlaces';
import { cn } from '@/lib/utils';

type MobileSheetSnap = 'collapsed' | 'half' | 'full';

const SIDEBAR_CATS: Array<{ key: PlaceCategory; label: string }> = [
  { key: 'food', label: 'Food & Dining' },
  { key: 'shop', label: 'Shops & Services' },
  { key: 'department', label: 'Academic Departments' },
  { key: 'lab', label: 'Labs & Classrooms' },
  { key: 'hall', label: 'Halls & Venues' },
  { key: 'facility', label: 'Facilities' },
];

export default function Explore() {
  const navigate = useNavigate();
  const {
    state: urlState,
    updateState,
    toggleCategory,
    clearCategories,
    selectPlace,
    selectBuilding,
    setStartNodeId,
  } = useUrlSync();
  const { isSaved, toggleSave, addRecent } = useSavedPlaces();

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [routeNodes, setRouteNodes] = useState<RouteNode[]>([]);
  const [routeEdges, setRouteEdges] = useState<RouteEdge[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedPlace, setSelectedPlace] = useState<CampusPlace | null>(null);
  const [selectedBuilding, setSelectedBuilding] = useState<Building | null>(null);
  const [desktopPanelOpen, setDesktopPanelOpen] = useState(true);
  const [mobileSnap, setMobileSnap] = useState<MobileSheetSnap>('collapsed');
  const [startPickerOpen, setStartPickerOpen] = useState(false);

  useEffect(() => {
    Promise.all([
      dataService.getBuildings(),
      dataService.getPlaces(),
      dataService.getRouteGraph(),
    ]).then(([blds, plcs, graph]) => {
      setBuildings(blds);
      setPlaces(plcs);
      setRouteNodes(graph.nodes);
      setRouteEdges(graph.edges);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (urlState.placeId) {
      dataService.getPlaceById(urlState.placeId).then((p) => {
        setSelectedPlace(p ?? null);
        setSelectedBuilding(null);
        if (p) addRecent(p.id);
      });
    } else if (urlState.buildingId) {
      dataService.getBuildingById(urlState.buildingId).then((b) => {
        setSelectedBuilding(b ?? null);
        setSelectedPlace(null);
      });
    } else {
      setSelectedPlace(null);
      setSelectedBuilding(null);
    }
  }, [urlState.placeId, urlState.buildingId, addRecent]);

  const startNode = useMemo(
    () => (urlState.startNodeId ? routeNodes.find((n) => n.id === urlState.startNodeId) : undefined),
    [routeNodes, urlState.startNodeId]
  );

  const filteredPlaces = useMemo(() => {
    if (urlState.categories.length === 0) return places;
    return places.filter((p) => urlState.categories.includes(p.category));
  }, [places, urlState.categories]);

  const buildingPlaces = useMemo(() => {
    if (!selectedBuilding) return [];
    return places.filter((p) => p.buildingId === selectedBuilding.id);
  }, [places, selectedBuilding]);

  const handleSelectPlace = useCallback(
    (placeId: string) => {
      selectPlace(placeId);
    },
    [selectPlace]
  );

  const handleSelectBuilding = useCallback(
    (buildingId: string) => {
      selectBuilding(buildingId);
    },
    [selectBuilding]
  );

  const cycleMobileSnap = useCallback(() => {
    setMobileSnap((prev) =>
      prev === 'collapsed' ? 'half' : prev === 'half' ? 'full' : 'collapsed'
    );
  }, []);

  const listTitle =
    urlState.categories.length > 0
      ? `${filteredPlaces.length} matching place${filteredPlaces.length === 1 ? '' : 's'}`
      : `Explore campus (${places.length})`;

  const renderPlaceList = (compact?: boolean) => {
    if (loading) {
      return (
        <div className="space-y-2 animate-pulse">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-16 rounded-card bg-elevated" />
          ))}
        </div>
      );
    }
    if (filteredPlaces.length === 0) {
      return (
        <EmptyState
          title="No places match this filter"
          description="Try clearing category filters or search across the whole campus."
          className="py-8"
        >
          <Button variant="outline" size="sm" onClick={clearCategories}>
            Show all places
          </Button>
        </EmptyState>
      );
    }
    return (
      <div className="flex flex-col gap-2">
        {filteredPlaces.map((p) => (
          <PlaceCard
            key={p.id}
            place={p}
            isSaved={isSaved(p.id)}
            onToggleSave={(e) => {
              e.preventDefault();
              toggleSave(p.id);
            }}
            compact={compact}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="relative flex h-full w-full flex-col lg:flex-row overflow-hidden">
      {/* Full-bleed Map Canvas with Floating Search & Category Chips */}
      <div className="relative flex-1 min-h-0 p-3 pb-24 lg:p-4 lg:pb-4 flex flex-col">
        {/* Top Floating Bar */}
        <div className="z-10 flex flex-col gap-2.5 mb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h1 className="text-lg font-bold text-ink-primary tracking-tight lg:hidden">SJEC ATLAS</h1>
              {startNode ? (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-green-300/60 bg-green-50 dark:border-green-800/60 dark:bg-green-950/40 px-2.5 py-1 text-xs font-medium text-atlas-confirmed">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <button
                    type="button"
                    onClick={() => setStartPickerOpen(true)}
                    className="truncate max-w-[190px] hover:underline"
                  >
                    Start: {startNode.label}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStartNodeId(undefined)}
                    aria-label="Clear starting point"
                    className="ml-0.5 rounded-full p-0.5 hover:bg-green-200/40"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setStartPickerOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full border border-subtle bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary hover:bg-elevated"
                >
                  <MapPin className="h-3 w-3 text-ink-muted" />
                  Location unavailable · Set start
                </button>
              )}
            </div>

            {!desktopPanelOpen && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDesktopPanelOpen(true)}
                className="hidden lg:inline-flex min-h-[44px]"
                aria-label="Open discovery panel"
              >
                <PanelRightOpen className="h-4 w-4" /> Places
              </Button>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('/search')}
            className="flex w-full items-center gap-3 rounded-xl border border-subtle bg-surface/95 px-4 min-h-[46px] text-left shadow-sm backdrop-blur-sm transition-colors hover:bg-elevated"
          >
            <Search className="h-5 w-5 text-ink-muted shrink-0" />
            <span className="text-sm text-ink-muted">Where do you want to go?</span>
          </button>

          <CategoryChips
            selected={urlState.categories}
            onToggle={toggleCategory}
            onClearAll={clearCategories}
          />
        </div>

        {/* Interactive Campus Map (MapLibre GL JS with automatic schematic fallback) */}
        <div className="flex-1 min-h-0">
          <CampusMap
            buildings={buildings}
            places={places}
            routeNodes={routeNodes}
            routeEdges={routeEdges}
            selectedCategories={urlState.categories}
            selectedPlaceId={urlState.placeId}
            selectedBuildingId={urlState.buildingId}
            startNode={startNode}
            onSelectPlace={handleSelectPlace}
            onSelectBuilding={handleSelectBuilding}
            onOpenStartPicker={() => setStartPickerOpen(true)}
          />
        </div>
      </div>

      {/* Desktop Contextual Side Panel (380px–420px, inspired by map.psu.edu) */}
      {desktopPanelOpen && (
        <aside
          aria-label="Campus places discovery panel"
          className="hidden lg:flex lg:flex-col lg:w-[390px] xl:w-[410px] lg:shrink-0 lg:border-l lg:border-subtle lg:bg-surface lg:overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-subtle">
            <h2 className="text-sm font-semibold text-ink-primary">{listTitle}</h2>
            <button
              type="button"
              onClick={() => setDesktopPanelOpen(false)}
              aria-label="Collapse discovery panel"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink-primary"
            >
              <PanelRightClose className="h-4 w-4" />
            </button>
          </div>

          {/* Multi-category checkbox filters synced with map & URL */}
          <div className="border-b border-subtle px-4 py-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Map Layers
              </span>
              {urlState.categories.length > 0 && (
                <button
                  type="button"
                  onClick={clearCategories}
                  className="text-[11px] font-medium text-atlas-accent hover:underline"
                >
                  Clear all
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SIDEBAR_CATS.map(({ key, label }) => {
                const checked = urlState.categories.includes(key);
                return (
                  <label
                    key={key}
                    className="flex items-center gap-2 rounded-md px-2 py-1 text-xs text-ink-secondary hover:bg-elevated cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCategory(key)}
                      className="rounded border-subtle accent-atlas-accent"
                    />
                    <span className="truncate">{label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3">{renderPlaceList(true)}</div>
        </aside>
      )}

      {/* Mobile Expandable Snap-Point Bottom Sheet */}
      <section
        aria-label="Campus places sheet"
        className={cn(
          'lg:hidden fixed left-0 right-0 bottom-[56px] z-20 flex flex-col rounded-t-sheet border-t border-subtle bg-surface shadow-xl transition-[height] duration-200',
          mobileSnap === 'collapsed' && 'h-20',
          mobileSnap === 'half' && 'h-[45vh]',
          mobileSnap === 'full' && 'h-[78vh]'
        )}
      >
        <button
          type="button"
          onClick={cycleMobileSnap}
          aria-label={`Toggle places sheet (${mobileSnap})`}
          className="flex w-full flex-col items-center gap-1.5 px-4 pt-2 pb-2.5 text-left"
        >
          <span className="h-1 w-10 rounded-full bg-ink-muted/30" />
          <div className="flex w-full items-center justify-between">
            <span className="text-sm font-semibold text-ink-primary">{listTitle}</span>
            <span className="inline-flex items-center gap-1 text-xs text-atlas-accent font-medium">
              {mobileSnap === 'full' ? (
                <>
                  Collapse <ChevronDown className="h-4 w-4" />
                </>
              ) : (
                <>
                  {mobileSnap === 'collapsed' ? 'Expand' : 'Full list'} <ChevronUp className="h-4 w-4" />
                </>
              )}
            </span>
          </div>
        </button>
        {mobileSnap !== 'collapsed' && (
          <div className="flex-1 overflow-y-auto px-4 pb-4">{renderPlaceList(false)}</div>
        )}
      </section>

      {/* Compact Place Preview Sheet */}
      <Sheet
        open={!!selectedPlace}
        onClose={() => selectPlace(undefined)}
        title={selectedPlace?.name}
      >
        {selectedPlace && (
          <PlacePreviewCard
            place={selectedPlace}
            isSaved={isSaved(selectedPlace.id)}
            startNodeId={urlState.startNodeId}
            onToggleSave={() => toggleSave(selectedPlace.id)}
            onSetAsStart={
              selectedPlace.routeNodeId
                ? () =>
                    updateState({
                      startNodeId: selectedPlace.routeNodeId,
                      placeId: undefined,
                      buildingId: undefined,
                    })
                : undefined
            }
            onClose={() => selectPlace(undefined)}
          />
        )}
      </Sheet>

      {/* Compact Building Preview Sheet */}
      <Sheet
        open={!!selectedBuilding}
        onClose={() => selectBuilding(undefined)}
        title={selectedBuilding?.name}
      >
        {selectedBuilding && (
          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="department">{selectedBuilding.abbreviation}</Badge>
              <VerificationBadge status={selectedBuilding.verification.status} />
            </div>
            {selectedBuilding.description && (
              <p className="text-sm text-ink-secondary">{selectedBuilding.description}</p>
            )}
            <p className="text-xs text-ink-muted">
              {selectedBuilding.floorIds.length} mapped floor(s) · {buildingPlaces.length} listed place(s)
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" className="min-h-[44px]" onClick={() => navigate(`/building/${selectedBuilding.id}`)}>
                <Building2 className="h-4 w-4" /> Explore Floors
              </Button>
              {selectedBuilding.entranceNodeIds[0] && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-[44px]"
                    onClick={() => {
                      const to = selectedBuilding.entranceNodeIds[0];
                      navigate(urlState.startNodeId ? `/navigate?from=${urlState.startNodeId}&to=${to}` : `/navigate?to=${to}`);
                    }}
                  >
                    <Navigation className="h-4 w-4" /> Get Directions
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-[44px]"
                    onClick={() =>
                      updateState({
                        startNodeId: selectedBuilding.entranceNodeIds[0],
                        placeId: undefined,
                        buildingId: undefined,
                      })
                    }
                  >
                    <MapPin className="h-4 w-4 text-atlas-confirmed" /> Set as starting point
                  </Button>
                </>
              )}
            </div>
            {buildingPlaces.length > 0 && (
              <div className="pt-2 border-t border-subtle space-y-2">
                <h4 className="text-xs font-semibold text-ink-muted uppercase tracking-wide">
                  Inside {selectedBuilding.abbreviation}
                </h4>
                <div className="flex flex-col gap-2">
                  {buildingPlaces.map((bp) => (
                    <PlaceCard
                      key={bp.id}
                      place={bp}
                      isSaved={isSaved(bp.id)}
                      onToggleSave={(e) => {
                        e.preventDefault();
                        toggleSave(bp.id);
                      }}
                      compact
                    />
                  ))}
                </div>
              </div>
            )}
          </Card>
        )}
      </Sheet>

      {/* Manual Starting Point Picker Modal */}
      <StartPointPickerModal
        open={startPickerOpen}
        nodes={routeNodes}
        currentStartNodeId={urlState.startNodeId}
        onSelectStartNode={(id) => setStartNodeId(id)}
        onClearStartNode={() => setStartNodeId(undefined)}
        onClose={() => setStartPickerOpen(false)}
      />
    </div>
  );
}
