import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Navigation, Calendar, MapPin, Building2 } from 'lucide-react';
import { dataService } from '@/services/dataService';
import type { CampusPlace, MenuCategory, MenuItem, Building, Floor } from '@/types/atlas';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { HonestFallback } from '@/components/common/HonestFallback';
import { EmptyState } from '@/components/common/EmptyState';
import { ShareButton } from '@/components/common/ShareButton';
import { ShopMenuSection } from '@/components/places/ShopMenuSection';
import { ContactActions } from '@/components/places/ContactActions';
import { useSavedPlaces } from '@/hooks/useSavedPlaces';
import { Bookmark, BookmarkCheck } from 'lucide-react';

export default function PlaceDetails() {
  const { placeId } = useParams<{ placeId: string }>();
  const navigate = useNavigate();
  const { isSaved, toggleSave, addRecent } = useSavedPlaces();

  const [place, setPlace] = useState<CampusPlace | null>(null);
  const [menuCats, setMenuCats] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [building, setBuilding] = useState<Building | undefined>();
  const [floor, setFloor] = useState<Floor | undefined>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!placeId) return;
    setLoading(true);
    Promise.all([
      dataService.getPlaceById(placeId),
      dataService.getMenuByPlaceId(placeId),
    ]).then(async ([p, menu]) => {
      setPlace(p ?? null);
      setMenuCats(menu.categories);
      setMenuItems(menu.items);
      if (p) {
        addRecent(p.id);
        if (p.buildingId) setBuilding(await dataService.getBuildingById(p.buildingId));
        if (p.floorId) {
          const floors = p.buildingId ? await dataService.getFloorsByBuilding(p.buildingId) : [];
          setFloor(floors.find(f => f.id === p.floorId));
        }
      }
      setLoading(false);
    });
  }, [placeId, addRecent]);

  if (loading) {
    return <div className="flex items-center justify-center h-64 text-ink-muted">Loading…</div>;
  }

  if (!place) {
    return (
      <div className="p-4">
        <EmptyState title="Place not found" description="This place doesn't exist or may have been removed." />
      </div>
    );
  }

  const saved = isSaved(place.id);
  const badgeVariant = place.category as 'food' | 'shop' | 'department' | 'lab' | 'hall' | 'facility';

  return (
    <div className="mx-auto max-w-2xl p-4 space-y-5">
      {/* Back button */}
      <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-sm text-ink-secondary hover:text-ink-primary transition-colors">
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      {/* Header */}
      <div className="space-y-2">
        <div className="flex h-40 items-center justify-center rounded-card bg-elevated border border-subtle">
          <Building2 className="h-16 w-16 text-ink-muted/30" strokeWidth={1} />
        </div>

        <h1 className="text-2xl font-bold text-ink-primary">{place.name}</h1>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={badgeVariant}>{place.category}</Badge>
          <VerificationBadge status={place.verification.status} />
          {place.verification.updatedAt && (
            <span className="text-xs text-ink-muted flex items-center gap-1">
              <Calendar className="h-3 w-3" /> Updated {place.verification.updatedAt}
            </span>
          )}
        </div>
      </div>

      {/* Location info */}
      {(building || place.landmarkNote) && (
        <div className="flex items-start gap-2 text-sm text-ink-secondary">
          <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-ink-muted" />
          <div>
            {building && (
              <Link to={`/building/${building.id}`} className="font-medium text-atlas-accent hover:underline">
                {building.name}
              </Link>
            )}
            {floor && <span className="text-ink-muted"> · {floor.label}</span>}
            {place.landmarkNote && <p className="text-xs text-ink-muted mt-0.5">{place.landmarkNote}</p>}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        {place.routeNodeId && (
          <Button onClick={() => navigate(`/navigate?to=${place.routeNodeId}`)}>
            <Navigation className="h-4 w-4" /> Get Directions
          </Button>
        )}
        <Button variant="outline" onClick={() => toggleSave(place.id)}>
          {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          {saved ? 'Saved' : 'Save'}
        </Button>
        <ShareButton title={place.name} />
      </div>

      {/* Temporary closure */}
      {place.temporaryClosureNote && (
        <div className="rounded-card border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30 p-3 text-sm text-red-700 dark:text-red-300">
          ⚠️ {place.temporaryClosureNote}
        </div>
      )}

      {/* Hours */}
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-ink-primary">Hours</h3>
        {!place.hoursConfirmed ? (
          <HonestFallback message="Hours not confirmed — verify with venue" />
        ) : place.hours && place.hours.length > 0 ? (
          <div className="grid grid-cols-2 gap-1 text-xs text-ink-secondary">
            {place.hours.map(h => (
              <div key={h.day} className="flex justify-between gap-2">
                <span className="font-medium uppercase">{h.day}</span>
                <span>{h.isClosed ? 'Closed' : `${h.openTime ?? '?'} – ${h.closeTime ?? '?'}`}</span>
              </div>
            ))}
          </div>
        ) : (
          <HonestFallback message="Hours not confirmed" />
        )}
      </div>

      {/* Contacts — only approved */}
      <ContactActions contacts={place.contacts} />

      {/* Description */}
      {place.longDescription && (
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-ink-primary">About</h3>
          <p className="text-sm text-ink-secondary">{place.longDescription}</p>
        </div>
      )}

      {/* Menu */}
      {place.hasMenu && <ShopMenuSection categories={menuCats} items={menuItems} />}

      {/* Department link */}
      {place.departmentId && (
        <div>
          <Link to={`/department/${place.departmentId}`} className="text-sm text-atlas-accent hover:underline">
            View Department →
          </Link>
        </div>
      )}
    </div>
  );
}
