import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Building2, Calendar, DoorOpen, Layers, Navigation } from 'lucide-react';
import { dataService } from '@/services/dataService';
import type { Building, CampusPlace, Department, Floor, Room } from '@/types/atlas';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { HonestFallback } from '@/components/common/HonestFallback';
import { ShareButton } from '@/components/common/ShareButton';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { PlaceCard } from '@/components/places/PlaceCard';
import { DepartmentCard } from '@/components/departments/DepartmentCard';
import { FloorSelector } from '@/components/buildings/FloorSelector';
import { SvgFloorViewer } from '@/components/buildings/SvgFloorViewer';
import { RoomPopover } from '@/components/buildings/RoomPopover';
import { useSavedPlaces } from '@/hooks/useSavedPlaces';
import { serializeMapDirectionsUrl } from '@/engines/mapping/urlState';
import { MessageText } from '@/ui-v2/i18n';

export default function BuildingPage() {
  const { buildingId } = useParams<{ buildingId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isSaved, toggleSave } = useSavedPlaces();
  const floorSectionRef = useRef<HTMLElement>(null);

  const [building, setBuilding] = useState<Building | null>(null);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);

  const urlFloorId = searchParams.get('floor') ?? undefined;
  const urlRoomId = searchParams.get('room') ?? undefined;

  useEffect(() => {
    if (!buildingId) return;
    let cancelled = false;
    setLoading(true);

    Promise.all([
      dataService.getBuildingById(buildingId),
      dataService.getFloorsByBuilding(buildingId),
      dataService.getAllRooms(),
      dataService.getPlaces(),
      dataService.getDepartments(),
    ]).then(([bld, flrs, allRooms, allPlaces, allDepts]) => {
      if (cancelled) return;
      setBuilding(bld ?? null);
      setFloors(flrs);
      setRooms(allRooms.filter((r) => r.buildingId === buildingId));
      setPlaces(allPlaces.filter((p) => p.buildingId === buildingId));
      setDepartments(allDepts.filter((d) => d.buildingId === buildingId));
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [buildingId]);

  const activeFloor = useMemo(() => {
    if (floors.length === 0) return undefined;
    return floors.find((f) => f.id === urlFloorId) ?? floors[0];
  }, [floors, urlFloorId]);

  const floorRooms = useMemo(() => {
    if (!activeFloor) return [];
    return rooms.filter((r) => r.floorId === activeFloor.id);
  }, [rooms, activeFloor]);

  const selectedRoom = useMemo(
    () => (urlRoomId ? rooms.find((r) => r.id === urlRoomId) : undefined),
    [rooms, urlRoomId]
  );

  const handleSelectFloor = (floorId: string) => {
    setSearchParams({ floor: floorId }, { replace: true });
  };

  const handleSelectRoom = (roomId: string) => {
    const rm = rooms.find((r) => r.id === roomId);
    const floorId = rm?.floorId ?? activeFloor?.id;
    const next: Record<string, string> = {};
    if (floorId) next.floor = floorId;
    next.room = roomId;
    setSearchParams(next, { replace: true });
  };

  const handleClearRoom = () => {
    if (activeFloor) {
      setSearchParams({ floor: activeFloor.id }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl p-4 space-y-4" aria-label="Loading building">
        <div className="h-5 w-16 rounded skeleton-shimmer" />
        <div className="h-8 w-2/3 rounded skeleton-shimmer" />
        <div className="h-48 rounded-card skeleton-shimmer" />
      </div>
    );
  }

  if (!building) {
    return (
      <div className="mx-auto max-w-3xl p-4">
        <EmptyState
          icon={Building2}
          title="Building not found"
          description="This building record could not be found."
        >
          <Button variant="outline" onClick={() => navigate('/')}>
            <MessageText source={"Back to Explore"} /></Button>
        </EmptyState>
      </div>
    );
  }

  const primaryEntranceNodeId = building.entranceNodeIds[0];

  return (
    <div className="mx-auto max-w-3xl p-4 space-y-5">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 min-h-[44px] px-1 text-sm text-ink-secondary hover:text-ink-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" /> <MessageText source={"Back"} /></button>

      {/* Building Header */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="department">{building.abbreviation}</Badge>
          <VerificationBadge status={building.verification.status} />
          {building.verification.updatedAt && (
            <span className="text-xs text-ink-muted flex items-center gap-1">
              <Calendar className="h-3 w-3" /> <MessageText source={"Updated"} afterSpace />{building.verification.updatedAt}
            </span>
          )}
        </div>
        <h1 className="text-2xl font-bold text-ink-primary">{building.name}</h1>
        {building.description && <p className="text-sm text-ink-secondary">{building.description}</p>}

        <div className="flex flex-wrap gap-2 pt-1">
          {floors.length > 0 && (
            <Button
              className="min-h-[44px]"
              onClick={() => floorSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
            >
              <Layers className="h-4 w-4" /> <MessageText source={"Explore Floors"} /></Button>
          )}
          {primaryEntranceNodeId && (
            <Button
              variant="outline"
              className="min-h-[44px]"
              onClick={() => navigate(serializeMapDirectionsUrl({ toNodeId: primaryEntranceNodeId }))}
            >
              <Navigation className="h-4 w-4" /> <MessageText source={"Navigate Here"} /></Button>
          )}
          <ShareButton title={building.name} size="md" />
        </div>
      </div>

      {/* Entrances & Accessibility */}
      <Card className="space-y-2">
        <h2 className="text-sm font-semibold text-ink-primary"><MessageText source={"Entrances & Accessibility"} /></h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="default" className="tabular-nums">
            <DoorOpen className="h-3 w-3 mr-1" /> {building.entranceNodeIds.length} <MessageText source={"mapped entrance(s)"} /></Badge>
          {building.accessibleEntranceNodeIds && building.accessibleEntranceNodeIds.length > 0 ? (
            <Badge variant="confirmed"><MessageText source={"Step-free entrance verified"} /></Badge>
          ) : (
            <HonestFallback message="Accessible entrance survey pending" />
          )}
        </div>
      </Card>

      {/* Interactive Indoor Floor Explorer */}
      <section ref={floorSectionRef} className="space-y-3">
        <h2 className="text-sm font-semibold text-ink-primary">
          <MessageText source={"Floor Directory & Indoor Explorer"} /></h2>

        {floors.length > 0 && activeFloor ? (
          <div className="space-y-3">
            <FloorSelector
              floors={floors}
              selectedFloorId={activeFloor.id}
              onSelectFloor={handleSelectFloor}
            />

            {!building.hasIndoorMap && (
              <HonestFallback message="Showing OpenStreetMap building outline & entrance — interior partitions pending campus survey" />
            )}

            {selectedRoom && (
              <RoomPopover
                room={selectedRoom}
                floorLabel={floors.find((f) => f.id === selectedRoom.floorId)?.label}
                department={departments.find((d) => d.roomId === selectedRoom.id || d.floorId === selectedRoom.floorId)}
                onClose={handleClearRoom}
              />
            )}

            <SvgFloorViewer
              floor={activeFloor}
              rooms={floorRooms}
              selectedRoomId={selectedRoom?.id}
              onSelectRoom={handleSelectRoom}
            />
          </div>
        ) : (
          <Card>
            <HonestFallback message="Indoor floor plans pending campus survey for this building" />
          </Card>
        )}
      </section>

      {/* Departments Housed Inside */}
      {departments.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-ink-primary"><MessageText source={"Departments Inside"} /></h2>
          <div className="flex flex-col gap-2">
            {departments.map((d) => (
              <DepartmentCard
                key={d.id}
                department={d}
                building={building}
                floor={floors.find((f) => f.id === d.floorId)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Popular Destinations Inside */}
      {places.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-ink-primary">
            <MessageText source={"Places Inside"} afterSpace />{building.abbreviation}
          </h2>
          <div className="flex flex-col gap-2">
            {places.map((p) => (
              <PlaceCard
                key={p.id}
                place={p}
                isSaved={isSaved(p.id)}
                onToggleSave={(e) => {
                  e.preventDefault();
                  toggleSave(p.id);
                }}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
