import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MapPin } from 'lucide-react';
import { dataService } from '@/services/dataService';
import type { Building, CampusPlace } from '@/types/atlas';
import { CampusMapView } from '@/components/map/CampusMapView';
import { CategoryChips } from '@/components/map/CategoryChips';
import { PlacePreviewCard } from '@/components/places/PlacePreviewCard';
import { PlaceCard } from '@/components/places/PlaceCard';
import { Sheet } from '@/components/common/Sheet';
import { Badge } from '@/components/common/Badge';
import { useUrlSync } from '@/hooks/useUrlSync';
import { useSavedPlaces } from '@/hooks/useSavedPlaces';

export default function Explore() {
  const navigate = useNavigate();
  const { state: urlState, toggleCategory, selectPlace } = useUrlSync();
  const { isSaved, toggleSave, addRecent } = useSavedPlaces();

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<CampusPlace | null>(null);

  useEffect(() => {
    dataService.getBuildings().then(setBuildings);
    dataService.getPlaces().then(setPlaces);
  }, []);

  // Sync URL placeId to selected place
  useEffect(() => {
    if (urlState.placeId) {
      dataService.getPlaceById(urlState.placeId).then(p => {
        setSelectedPlace(p ?? null);
        if (p) addRecent(p.id);
      });
    } else {
      setSelectedPlace(null);
    }
  }, [urlState.placeId, addRecent]);

  const filteredPlaces = useMemo(() => {
    if (urlState.categories.length === 0) return places;
    return places.filter(p => urlState.categories.includes(p.category));
  }, [places, urlState.categories]);

  const handleSelectPlace = useCallback((placeId: string) => {
    selectPlace(placeId);
  }, [selectPlace]);

  const handleSelectBuilding = useCallback((buildingId: string) => {
    navigate(`/building/${buildingId}`);
  }, [navigate]);

  return (
    <div className="flex h-full flex-col lg:flex-row">
      {/* Map / Main Canvas */}
      <div className="flex-1 flex flex-col p-4 gap-4 lg:overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-ink-primary tracking-tight">SJEC ATLAS</h1>
            <Badge variant="unavailable">
              <MapPin className="h-3 w-3 mr-0.5" /> Location unavailable
            </Badge>
          </div>
        </div>

        {/* Search bar trigger */}
        <button
          onClick={() => navigate('/search')}
          className="flex items-center gap-3 rounded-xl border border-subtle bg-surface px-4 py-3 text-left shadow-sm transition-colors hover:bg-elevated"
        >
          <Search className="h-5 w-5 text-ink-muted" />
          <span className="text-sm text-ink-muted">Where do you want to go?</span>
        </button>

        {/* Category chips */}
        <CategoryChips selected={urlState.categories} onToggle={toggleCategory} />

        {/* Campus map */}
        <CampusMapView
          buildings={buildings}
          places={places}
          selectedCategories={urlState.categories}
          selectedPlaceId={urlState.placeId}
          onSelectPlace={handleSelectPlace}
          onSelectBuilding={handleSelectBuilding}
        />
      </div>

      {/* Desktop Side Panel for place list */}
      <div className="hidden lg:flex lg:flex-col lg:w-[400px] lg:border-l lg:border-subtle lg:bg-surface lg:overflow-y-auto">
        <div className="p-4 border-b border-subtle">
          <h2 className="text-sm font-semibold text-ink-primary">
            {urlState.categories.length > 0
              ? `${filteredPlaces.length} places`
              : `All places (${places.length})`}
          </h2>
        </div>
        <div className="flex flex-col gap-2 p-3">
          {filteredPlaces.map(p => (
            <PlaceCard
              key={p.id}
              place={p}
              isSaved={isSaved(p.id)}
              onToggleSave={(e) => { e.preventDefault(); toggleSave(p.id); }}
              compact
            />
          ))}
        </div>
      </div>

      {/* Mobile place list (below map) */}
      <div className="lg:hidden px-4 pb-4">
        <h2 className="text-sm font-semibold text-ink-primary mb-2">
          {urlState.categories.length > 0
            ? `${filteredPlaces.length} places`
            : `Explore (${places.length})`}
        </h2>
        <div className="flex flex-col gap-2">
          {filteredPlaces.map(p => (
            <PlaceCard
              key={p.id}
              place={p}
              isSaved={isSaved(p.id)}
              onToggleSave={(e) => { e.preventDefault(); toggleSave(p.id); }}
            />
          ))}
        </div>
      </div>

      {/* Place preview sheet */}
      <Sheet open={!!selectedPlace} onClose={() => selectPlace(undefined)} title={selectedPlace?.name}>
        {selectedPlace && (
          <PlacePreviewCard
            place={selectedPlace}
            isSaved={isSaved(selectedPlace.id)}
            onToggleSave={() => toggleSave(selectedPlace.id)}
            onClose={() => selectPlace(undefined)}
          />
        )}
      </Sheet>
    </div>
  );
}
