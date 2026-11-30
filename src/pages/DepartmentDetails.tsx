import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, Calendar, Clock, GraduationCap, MapPin, Navigation, Search } from 'lucide-react';
import { dataService } from '@/services/dataService';
import type { Building, CampusPlace, Department, Floor, StaffMember } from '@/types/atlas';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { HonestFallback } from '@/components/common/HonestFallback';
import { ShareButton } from '@/components/common/ShareButton';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { OfficialContactBlock } from '@/components/departments/OfficialContactBlock';
import { StaffCard } from '@/components/departments/StaffCard';
import { serializeMapDirectionsUrl } from '@/engines/mapping/urlState';
import { MessageText } from '@/ui-v2/i18n';

export default function DepartmentDetails() {
  const { deptId } = useParams<{ deptId: string }>();
  const navigate = useNavigate();

  const [department, setDepartment] = useState<Department | null>(null);
  const [place, setPlace] = useState<CampusPlace | undefined>();
  const [building, setBuilding] = useState<Building | undefined>();
  const [floor, setFloor] = useState<Floor | undefined>();
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [staffFilter, setStaffFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!deptId) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      dataService.getDepartmentById(deptId),
      dataService.getStaffByDepartment(deptId),
    ]).then(async ([dept, members]) => {
      if (cancelled) return;
      setDepartment(dept ?? null);
      setStaffList(members);
      if (dept) {
        const [plc, bld, flrs] = await Promise.all([
          dataService.getPlaceById(dept.placeId),
          dept.buildingId ? dataService.getBuildingById(dept.buildingId) : Promise.resolve(undefined),
          dept.buildingId ? dataService.getFloorsByBuilding(dept.buildingId) : Promise.resolve([]),
        ]);
        if (cancelled) return;
        setPlace(plc);
        setBuilding(bld);
        setFloor(flrs.find((f) => f.id === dept.floorId));
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [deptId]);

  const hodMember = useMemo(
    () => (department?.hodStaffId ? staffList.find((s) => s.id === department.hodStaffId) : undefined),
    [department, staffList]
  );

  const filteredStaff = useMemo(() => {
    const q = staffFilter.trim().toLowerCase();
    if (!q) return staffList;
    return staffList.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.designation.toLowerCase().includes(q) ||
        (s.specializations ?? []).some((sp) => sp.toLowerCase().includes(q))
    );
  }, [staffList, staffFilter]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl p-4 space-y-4" aria-label="Loading department">
        <div className="h-5 w-16 rounded skeleton-shimmer" />
        <div className="h-8 w-2/3 rounded skeleton-shimmer" />
        <div className="h-24 rounded-card skeleton-shimmer" />
        <div className="h-32 rounded-card skeleton-shimmer" />
      </div>
    );
  }

  if (!department) {
    return (
      <div className="mx-auto max-w-2xl p-4">
        <EmptyState
          icon={GraduationCap}
          title="Department not found"
          description="This academic department could not be located."
        >
          <Button variant="outline" onClick={() => navigate('/directory')}>
            <MessageText source={"Back to Directory"} /></Button>
        </EmptyState>
      </div>
    );
  }

  const officeRouteNodeId = place?.routeNodeId;

  return (
    <div className="mx-auto max-w-2xl p-4 space-y-5">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 min-h-[44px] px-1 text-sm text-ink-secondary hover:text-ink-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" /> <MessageText source={"Back"} /></button>

      {/* Header */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="department">{department.abbreviation}</Badge>
          <VerificationBadge status={department.verification.status} />
          {department.verification.updatedAt && (
            <span className="text-xs text-ink-muted flex items-center gap-1">
              <Calendar className="h-3 w-3" /> <MessageText source={"Updated"} afterSpace />{department.verification.updatedAt}
            </span>
          )}
        </div>
        <h1 className="text-2xl font-bold text-ink-primary">{department.officialName}</h1>
        {department.description && (
          <p className="text-sm text-ink-secondary">{department.description}</p>
        )}
      </div>

      {/* Office Location + Actions */}
      <Card className="space-y-3">
        <div className="flex items-start gap-2.5">
          <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-atlas-accent" />
          <div className="text-sm">
            {building ? (
              <Link
                to={
                  floor
                    ? `/building/${building.id}?floor=${floor.id}`
                    : `/building/${building.id}`
                }
                className="font-medium text-atlas-accent hover:underline"
              >
                {building.name}
              </Link>
            ) : (
              <span className="text-ink-primary font-medium"><MessageText source={"Department Office"} /></span>
            )}
            {floor && <span className="text-ink-muted"> · {floor.label}</span>}
            {place?.landmarkNote && (
              <p className="text-xs text-ink-muted mt-0.5">{place.landmarkNote}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-ink-secondary">
          <Clock className="h-3.5 w-3.5 text-ink-muted shrink-0" />
          {department.officeHoursNote ? (
            <span>{department.officeHoursNote}</span>
          ) : (
            <HonestFallback message="Office hours not confirmed" />
          )}
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {officeRouteNodeId && (
            <Button className="min-h-[44px]" onClick={() => navigate(serializeMapDirectionsUrl({ toNodeId: officeRouteNodeId }))}>
              <Navigation className="h-4 w-4" /> <MessageText source={"Navigate to Department Office"} /></Button>
          )}
          {building && (
            <Button
              variant="outline"
              className="min-h-[44px]"
              onClick={() => navigate(`/building/${building.id}`)}
            >
              <Building2 className="h-4 w-4" /> <MessageText source={"View Building"} /></Button>
          )}
          <ShareButton title={`${department.officialName} (${department.abbreviation})`} size="md" />
        </div>
      </Card>

      {/* Official Department Contacts */}
      <OfficialContactBlock
        officialEmail={department.officialEmail}
        officialPhone={department.officialPhone}
        emptyMessage="Official department contacts pending verification from sjec.ac.in"
      />

      {/* HOD Highlight Card */}
      {hodMember && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-ink-primary"><MessageText source={"Head of Department"} /></h2>
          <StaffCard
            staff={hodMember}
            department={department}
            building={hodMember.officeBuildingId ? building : undefined}
            floor={hodMember.officeFloorId ? floor : undefined}
            isHod
          />
        </section>
      )}

      {/* Searchable Staff List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink-primary">
            <MessageText source={"Faculty & Staff"} afterSpace /><span className="tabular-nums text-xs font-normal text-ink-muted">({staffList.length})</span>
          </h2>
        </div>

        {staffList.length > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-subtle bg-surface px-3 min-h-[44px]">
            <Search className="h-4 w-4 text-ink-muted shrink-0" />
            <input
              type="search"
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              placeholder={`Search ${department.abbreviation} staff…`}
              aria-label={`Search ${department.abbreviation} staff`}
              className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
            />
          </div>
        )}

        {filteredStaff.length > 0 ? (
          <div className="flex flex-col gap-2">
            {filteredStaff.map((member) => (
              <StaffCard
                key={member.id}
                staff={member}
                department={department}
                building={member.officeBuildingId ? building : undefined}
                floor={member.officeFloorId ? floor : undefined}
                isHod={member.id === department.hodStaffId}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-card border border-dashed border-subtle p-4">
            <HonestFallback
              message={
                staffList.length === 0
                  ? 'No public staff profiles verified yet — pending department survey'
                  : 'No staff members match your search'
              }
            />
          </div>
        )}
      </section>
    </div>
  );
}
