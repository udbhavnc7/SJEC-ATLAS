import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MapPin, ChevronUp, ChevronDown, PanelRightClose, PanelRightOpen, Building2, Navigation } from 'lucide-react';
import { dataService } from '@/services/dataService';
import type { Building, CampusPlace } from '@/types/atlas';
import { CampusMapView } from '@/components/map/CampusMapView';
import { CategoryChips } from '@/components/map/CategoryChips';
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

export default function Explore() {
  const navigate = useNavigate();
  const { state: urlState, toggleCategory, clearCategories, selectPlace, selectBuilding } = useUrlSync();
  const { isSaved, toggleSave, addRecent } = useSavedPlaces();

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPlace, setSelectedPlace] = useState<CampusPlace | null>(null);
  const [selectedBuilding, setSelectedBuilding] = useState<Building | null>(null);
  const [desktopPanelOpen, setDesktopPanelOpen] = useState(true);
  const [mobileSnap, setMobileSnap] = useState<MobileSheetSnap>('collapsed');

  useEffect(() => {
    Promise.all([dataService.getBuildings(), dataService.getPlaces()]).then(([blds, plcs]) => {
      setBuildings(blds);
      setPlaces(plcs);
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
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-lg font-bold text-ink-primary tracking-tight lg:hidden">SJEC ATLAS</h1>
              <Badge variant="unavailable" className="shrink-0">
                <MapPin className="h-3 w-3 mr-1" /> Location unavailable
              </Badge>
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

        {/* Interactive Schematic Campus Map */}
        <div className="flex-1 min-h-0">
          <CampusMapView
            buildings={buildings}
            places={places}
            selectedCategories={urlState.categories}
            selectedPlaceId={urlState.placeId}
            selectedBuildingId={urlState.buildingId}
            onSelectPlace={handleSelectPlace}
            onSelectBuilding={handleSelectBuilding}
          />
        </div>
      </div>

      {/* Desktop Contextual Side Panel (380px–420px) */}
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
            onToggleSave={() => toggleSave(selectedPlace.id)}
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
                <Building2 className="h-4 w-4" /> Explore Building
              </Button>
              {selectedBuilding.entranceNodeIds[0] && (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-[44px]"
                  onClick={() => navigate(`/navigate?to=${selectedBuilding.entranceNodeIds[0]}`)}
                >
                  <Navigation className="h-4 w-4" /> Get Directions
                </Button>
              )}
            </div>
            {buildingPlaces.length > 0 && (
              <div className="pt-2 border-t border-subtle space-y-2">
                <h4 className="text-xs font-semibold text-ink-muted uppercase tracking-wide">Inside {selectedBuilding.abbreviation}</h4>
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
    </div>
  );
}
