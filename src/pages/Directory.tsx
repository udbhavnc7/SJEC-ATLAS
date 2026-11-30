import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Utensils,
  ShoppingBag,
  GraduationCap,
  Users,
  FlaskConical,
  Compass,
  Theater,
  Trophy,
  Map as MapIcon,
  List,
  Search,
  type LucideIcon,
} from 'lucide-react';
import { dataService } from '@/services/dataService';
import type { Building, CampusPlace, Department, Floor, PlaceCategory, Room, StaffMember } from '@/types/atlas';
import { PlaceCard } from '@/components/places/PlaceCard';
import { DepartmentCard } from '@/components/departments/DepartmentCard';
import { StaffCard } from '@/components/departments/StaffCard';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { HonestFallback } from '@/components/common/HonestFallback';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useSavedPlaces } from '@/hooks/useSavedPlaces';
import { cn } from '@/lib/utils';
import { useUiV2Shell } from '@/ui-v2/ShellContext';
import { MessageText } from '@/ui-v2/i18n';
import { useLocale } from '@/ui-v2/i18n';
import { getLocalizedPlaceAliases, getLocalizedPlaceName } from '@/ui-v2/i18n/placeLocalization';

interface GroupHeader {
  id: string;
  title: string;
  icon: LucideIcon;
  mapCategories?: PlaceCategory[];
}

const groups: GroupHeader[] = [
  { id: 'food', title: 'Food & Drinks', icon: Utensils, mapCategories: ['food'] },
  { id: 'shop', title: 'Shops & Services', icon: ShoppingBag, mapCategories: ['shop'] },
  { id: 'department', title: 'Academic Departments', icon: GraduationCap, mapCategories: ['department'] },
  { id: 'staff', title: 'Faculty & Staff', icon: Users },
  { id: 'labs', title: 'Laboratories & Classrooms', icon: FlaskConical, mapCategories: ['lab', 'classroom'] },
  { id: 'facilities', title: 'Facilities', icon: Compass, mapCategories: ['facility', 'admin'] },
  { id: 'halls', title: 'Halls & Event Venues', icon: Theater, mapCategories: ['hall'] },
  { id: 'sports', title: 'Sports & Recreation', icon: Trophy, mapCategories: ['sports'] },
];

export default function Directory() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const inUiV2Shell = useUiV2Shell();
  const { locale } = useLocale();
  const { isSaved, toggleSave } = useSavedPlaces();

  const [filter, setFilter] = useState(() => searchParams.get('q') ?? '');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [loading, setLoading] = useState(true);

  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);

  useEffect(() => {
    Promise.all([
      dataService.getPlaces(),
      dataService.getDepartments(),
      dataService.getAllPublicStaff(),
      dataService.getAllRooms(),
      dataService.getBuildings(),
      dataService.getAllFloors(),
    ]).then(([plcs, depts, stf, rms, blds, flrs]) => {
      setPlaces(plcs);
      setDepartments(depts);
      setStaff(stf);
      setRooms(rms);
      setBuildings(blds);
      setFloors(flrs);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (inUiV2Shell) setFilter(searchParams.get('q') ?? '');
  }, [inUiV2Shell, searchParams]);

  const buildingMap = useMemo(() => new Map(buildings.map((b) => [b.id, b])), [buildings]);
  const floorMap = useMemo(() => new Map(floors.map((f) => [f.id, f])), [floors]);
  const departmentMap = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);

  const q = filter.trim().toLowerCase();

  const localizedPlaces = useMemo(
    () => places.map((place) => ({ ...place, name: getLocalizedPlaceName(place, locale) })),
    [places, locale]
  );

  const filteredPlaces = useMemo(
    () =>
      q
        ? localizedPlaces.filter(
            (p) =>
              p.name.toLowerCase().includes(q) ||
              getLocalizedPlaceAliases(p, locale).some((alias) => alias.toLowerCase().includes(q)) ||
              (p.shortDescription ?? '').toLowerCase().includes(q) ||
              (p.landmarkNote ?? '').toLowerCase().includes(q)
          )
        : localizedPlaces,
    [localizedPlaces, q, locale]
  );

  const filteredDepartments = useMemo(
    () =>
      q
        ? departments.filter(
            (d) =>
              d.officialName.toLowerCase().includes(q) ||
              d.abbreviation.toLowerCase().includes(q)
          )
        : departments,
    [departments, q]
  );

  const filteredStaff = useMemo(
    () =>
      q
        ? staff.filter(
            (s) =>
              s.name.toLowerCase().includes(q) ||
              s.designation.toLowerCase().includes(q) ||
              (departmentMap.get(s.departmentId)?.abbreviation.toLowerCase().includes(q) ?? false)
          )
        : staff,
    [staff, q, departmentMap]
  );

  const filteredRooms = useMemo(
    () =>
      q
        ? rooms.filter(
            (r) =>
              r.name.toLowerCase().includes(q) ||
              (r.roomNumber ?? '').toLowerCase().includes(q)
          )
        : rooms,
    [rooms, q]
  );

  const handleViewToggle = (mode: 'list' | 'map') => {
    setViewMode(mode);
    if (mode === 'map') {
      navigate('/');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl p-4 space-y-4" aria-label="Loading directory">
        <div className="h-8 w-48 rounded skeleton-shimmer" />
        <div className="h-12 rounded-xl skeleton-shimmer" />
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="h-24 rounded-card skeleton-shimmer" />
        ))}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl p-4 space-y-5">
      {/* Header + List/Map toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink-primary"><MessageText source={"Campus Directory"} /></h1>
          <p className="text-xs text-ink-muted">
            <MessageText source={"Browse food outlets, shops, academic departments, faculty, labs, and venues."} /></p>
        </div>
        <div className="inline-flex rounded-lg border border-subtle bg-elevated p-1">
          <button
            type="button"
            onClick={() => handleViewToggle('list')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3 min-h-[38px] text-xs font-medium transition-colors',
              viewMode === 'list' ? 'bg-surface text-ink-primary shadow-sm' : 'text-ink-muted'
            )}
          >
            <List className="h-3.5 w-3.5" /> <MessageText source={"List"} /></button>
          <button
            type="button"
            onClick={() => handleViewToggle('map')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3 min-h-[38px] text-xs font-medium transition-colors',
              viewMode === 'map' ? 'bg-surface text-ink-primary shadow-sm' : 'text-ink-muted'
            )}
          >
            <MapIcon className="h-3.5 w-3.5" /> <MessageText source={"View on Map"} /></button>
        </div>
      </div>

      {/* Inline filter */}
      {!inUiV2Shell && (
        <div className="flex items-center gap-2 rounded-xl border border-subtle bg-surface px-3 min-h-[48px] shadow-sm transition-all focus-within:border-atlas-accent/50 focus-within:shadow-md">
          <Search className="h-4 w-4 text-ink-muted shrink-0" />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter directory…"
            aria-label="Filter directory"
            className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
        </div>
      )}

      {/* Category Groups */}
      <div className="space-y-6">
        {groups.map((group) => {
          const Icon = group.icon;

          let itemsContent: React.ReactNode = null;
          let count = 0;

          if (group.id === 'department') {
            count = filteredDepartments.length;
            itemsContent = filteredDepartments.map((dept) => (
              <DepartmentCard
                key={dept.id}
                department={dept}
                building={dept.buildingId ? buildingMap.get(dept.buildingId) : undefined}
                floor={dept.floorId ? floorMap.get(dept.floorId) : undefined}
              />
            ));
          } else if (group.id === 'staff') {
            count = filteredStaff.length;
            itemsContent = filteredStaff.map((member) => {
              const dept = departmentMap.get(member.departmentId);
              return (
                <StaffCard
                  key={member.id}
                  staff={member}
                  department={dept}
                  building={member.officeBuildingId ? buildingMap.get(member.officeBuildingId) : undefined}
                  floor={member.officeFloorId ? floorMap.get(member.officeFloorId) : undefined}
                  isHod={dept?.hodStaffId === member.id}
                />
              );
            });
          } else if (group.id === 'labs') {
            const labPlaces = filteredPlaces.filter((p) => p.category === 'lab' || p.category === 'classroom');
            const extraRooms = filteredRooms.filter(
              (r) =>
                (r.type === 'lab' || r.type === 'classroom') &&
                !labPlaces.some((lp) => lp.roomId === r.id)
            );
            count = labPlaces.length + extraRooms.length;
            itemsContent = (
              <>
                {labPlaces.map((p) => (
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
                {extraRooms.map((r) => {
                  const bld = buildingMap.get(r.buildingId);
                  const flr = floorMap.get(r.floorId);
                  return (
                    <Link
                      key={r.id}
                      to={`/building/${r.buildingId}?floor=${r.floorId}&room=${r.id}`}
                      className="flex items-center justify-between gap-3 rounded-card border border-subtle bg-surface p-3 hover:bg-elevated"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-medium text-ink-primary truncate">
                            {r.roomNumber ? `Room ${r.roomNumber} — ${r.name}` : r.name}
                          </span>
                          <VerificationBadge status={r.verification.status} compact />
                        </div>
                        <p className="text-xs text-ink-muted">
                          {[bld?.abbreviation, flr?.label].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </>
            );
          } else {
            const groupPlaces = filteredPlaces.filter((p) =>
              group.mapCategories?.includes(p.category)
            );
            count = groupPlaces.length;
            itemsContent = groupPlaces.map((p) => (
              <PlaceCard
                key={p.id}
                place={p}
                isSaved={isSaved(p.id)}
                onToggleSave={(e) => {
                  e.preventDefault();
                  toggleSave(p.id);
                }}
              />
            ));
          }

          if (q && count === 0) return null;

          return (
            <section key={group.id} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Icon className="h-4 w-4 text-atlas-accent" />
                  <h2 className="text-sm font-semibold text-ink-primary">
                    {group.title}{' '}
                    <span className="tabular-nums text-xs font-normal text-ink-muted">({count})</span>
                  </h2>
                </div>
                {group.mapCategories && count > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate(`/?cat=${group.mapCategories!.join(',')}`)}
                  >
                    <MapIcon className="h-3.5 w-3.5" /> <MessageText source={"View on Map"} /></Button>
                )}
              </div>

              {count > 0 ? (
                <div className="flex flex-col gap-2">{itemsContent}</div>
              ) : (
                <div className="rounded-card border border-dashed border-subtle p-3">
                  <HonestFallback message="No verified entries yet — pending campus survey" />
                </div>
              )}
            </section>
          );
        })}

        {q &&
          filteredPlaces.length === 0 &&
          filteredDepartments.length === 0 &&
          filteredStaff.length === 0 &&
          filteredRooms.length === 0 && (
            <EmptyState
              title="No matching entries"
              description={`No directory items match "${filter}".`}
            >
              <Button variant="outline" size="sm" onClick={() => setFilter('')}>
                <MessageText source={"Clear filter"} /></Button>
            </EmptyState>
          )}
      </div>
    </div>
  );
}
