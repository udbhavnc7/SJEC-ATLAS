import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Navigation, Calendar, MapPin, Building2, Bookmark, BookmarkCheck } from 'lucide-react';
import { dataService } from '@/services/dataService';
import type { CampusPlace, MenuCategory, MenuItem, Building, Floor, Room } from '@/types/atlas';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { HonestFallback } from '@/components/common/HonestFallback';
import { EmptyState } from '@/components/common/EmptyState';
import { ShareButton } from '@/components/common/ShareButton';
import { ShopMenuSection } from '@/components/places/ShopMenuSection';
import { ContactActions } from '@/components/places/ContactActions';
import { useSavedPlaces } from '@/hooks/useSavedPlaces';
import { serializeMapDirectionsUrl } from '@/engines/mapping/urlState';
import { MessageText } from '@/ui-v2/i18n';

export default function PlaceDetails() {
  const { placeId } = useParams<{ placeId: string }>();
  const navigate = useNavigate();
  const { isSaved, toggleSave, addRecent } = useSavedPlaces();

  const [place, setPlace] = useState<CampusPlace | null>(null);
  const [menuCats, setMenuCats] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [building, setBuilding] = useState<Building | undefined>();
  const [floor, setFloor] = useState<Floor | undefined>();
  const [room, setRoom] = useState<Room | undefined>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!placeId) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      dataService.getPlaceById(placeId),
      dataService.getMenuByPlaceId(placeId),
    ]).then(async ([p, menu]) => {
      if (cancelled) return;
      setPlace(p ?? null);
      setMenuCats(menu.categories);
      setMenuItems(menu.items);
      if (p) {
        addRecent(p.id);
        const [bld, flrs, rms] = await Promise.all([
          p.buildingId ? dataService.getBuildingById(p.buildingId) : Promise.resolve(undefined),
          p.buildingId ? dataService.getFloorsByBuilding(p.buildingId) : Promise.resolve([]),
          p.floorId ? dataService.getRoomsByFloor(p.floorId) : Promise.resolve([]),
        ]);
        if (cancelled) return;
        setBuilding(bld);
        setFloor(flrs.find((f) => f.id === p.floorId));
        setRoom(rms.find((r) => r.id === p.roomId));
      } else {
        setBuilding(undefined);
        setFloor(undefined);
        setRoom(undefined);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [placeId, addRecent]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl p-4 space-y-4" aria-label="Loading place details">
        <div className="h-5 w-16 rounded skeleton-shimmer" />
        <div className="h-40 rounded-card skeleton-shimmer" />
        <div className="h-7 w-2/3 rounded skeleton-shimmer" />
        <div className="flex gap-2">
          <div className="h-6 w-20 rounded-full skeleton-shimmer" />
          <div className="h-6 w-24 rounded-full skeleton-shimmer" />
        </div>
        <div className="h-10 w-full rounded-lg skeleton-shimmer" />
      </div>
    );
  }

  if (!place) {
    return (
      <div className="mx-auto max-w-2xl p-4">
        <EmptyState
          title="Place not found"
          description="This place doesn't exist or may have been removed."
        >
          <Button variant="outline" onClick={() => navigate('/')}>
            <MessageText source={"Back to Explore"} /></Button>
        </EmptyState>
      </div>
    );
  }

  const saved = isSaved(place.id);
  const badgeVariant = place.category as 'food' | 'shop' | 'department' | 'lab' | 'hall' | 'facility';

  return (
    <div className="mx-auto max-w-2xl p-4 space-y-5">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 min-h-[44px] px-1 text-sm text-ink-secondary hover:text-ink-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" /> <MessageText source={"Back"} /></button>

      <div className="space-y-2.5">
        <div className="flex h-40 items-center justify-center rounded-card bg-elevated border border-subtle overflow-hidden">
          {place.imageUrls?.[0] ? (
            <img src={place.imageUrls[0]} alt={place.name} className="h-full w-full object-cover" />
          ) : (
            <Building2 className="h-16 w-16 text-ink-muted/30" strokeWidth={1} />
          )}
        </div>

        <h1 className="text-2xl font-bold text-ink-primary">{place.name}</h1>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={badgeVariant}>{place.category}</Badge>
          <VerificationBadge status={place.verification.status} />
          {place.verification.updatedAt && (
            <span className="text-xs text-ink-muted flex items-center gap-1">
              <Calendar className="h-3 w-3" /> <MessageText source={"Updated"} afterSpace />{place.verification.updatedAt}
            </span>
          )}
        </div>
      </div>

      {(building || place.landmarkNote) && (
        <div className="flex items-start gap-2 rounded-card border border-subtle bg-surface p-3 text-sm text-ink-secondary">
          <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-ink-muted" />
          <div className="space-y-0.5">
            <div>
              {building && (
                <Link to={`/building/${building.id}`} className="font-medium text-atlas-accent hover:underline">
                  {building.name}
                </Link>
              )}
              {floor && <span className="text-ink-muted"> · {floor.label}</span>}
              {room?.roomNumber && (
                <span className="tabular-nums text-ink-muted"> <MessageText source={"· Room"} afterSpace />{room.roomNumber}</span>
              )}
            </div>
            {place.landmarkNote && <p className="text-xs text-ink-muted">{place.landmarkNote}</p>}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {place.routeNodeId && (
          <Button className="min-h-[44px]" onClick={() => navigate(serializeMapDirectionsUrl({ toNodeId: place.routeNodeId! }))}>
            <Navigation className="h-4 w-4" /> <MessageText source={"Get Directions"} /></Button>
        )}
        <Button className="min-h-[44px]" variant="outline" onClick={() => toggleSave(place.id)}>
          {saved ? <BookmarkCheck className="h-4 w-4 text-atlas-accent" /> : <Bookmark className="h-4 w-4" />}
          {saved ? 'Saved' : 'Save'}
        </Button>
        <ShareButton title={place.name} size="md" />
      </div>

      {place.temporaryClosureNote && (
        <div className="rounded-card border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30 p-3 text-sm text-red-700 dark:text-red-300">
          {place.temporaryClosureNote}
        </div>
      )}

      <div className="space-y-1.5 rounded-card border border-subtle bg-surface p-3">
        <h3 className="text-sm font-semibold text-ink-primary"><MessageText source={"Hours"} /></h3>
        {!place.hoursConfirmed ? (
          <HonestFallback message="Hours not confirmed" />
        ) : place.hours && place.hours.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-ink-secondary">
            {place.hours.map((h) => (
              <div key={h.day} className="flex justify-between gap-2">
                <span className="font-medium uppercase">{h.day}</span>
                <span className="tabular-nums">
                  {h.isClosed ? 'Closed' : `${h.openTime ?? '?'} – ${h.closeTime ?? '?'}`}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <HonestFallback message="Hours not confirmed" />
        )}
      </div>

      <ContactActions contacts={place.contacts} />

      {(place.longDescription || place.shortDescription) && (
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-ink-primary"><MessageText source={"About"} /></h3>
          <p className="text-sm text-ink-secondary">{place.longDescription ?? place.shortDescription}</p>
        </div>
      )}

      {place.hasMenu && <ShopMenuSection categories={menuCats} items={menuItems} />}

      {place.departmentId && (
        <div>
          <Link to={`/department/${place.departmentId}`} className="text-sm font-medium text-atlas-accent hover:underline">
            <MessageText source={"View Department →"} /></Link>
        </div>
      )}
    </div>
  );
}
