import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, Calendar, Clock, GraduationCap, MapPin, Navigation, User } from 'lucide-react';
import { dataService } from '@/services/dataService';
import type { Building, Department, Floor, Room, StaffMember } from '@/types/atlas';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { HonestFallback } from '@/components/common/HonestFallback';
import { ShareButton } from '@/components/common/ShareButton';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { OfficialContactBlock } from '@/components/departments/OfficialContactBlock';
import { serializeMapDirectionsUrl } from '@/engines/mapping/urlState';
import { MessageText } from '@/ui-v2/i18n';

export default function StaffDetails() {
  const { staffId } = useParams<{ staffId: string }>();
  const navigate = useNavigate();

  const [member, setMember] = useState<StaffMember | null>(null);
  const [department, setDepartment] = useState<Department | undefined>();
  const [building, setBuilding] = useState<Building | undefined>();
  const [floor, setFloor] = useState<Floor | undefined>();
  const [room, setRoom] = useState<Room | undefined>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!staffId) return;
    let cancelled = false;
    setLoading(true);
    dataService.getStaffById(staffId).then(async (s) => {
      if (cancelled) return;
      setMember(s ?? null);
      if (s) {
        const [dept, bld, flrs, rms] = await Promise.all([
          dataService.getDepartmentById(s.departmentId),
          s.officeBuildingId ? dataService.getBuildingById(s.officeBuildingId) : Promise.resolve(undefined),
          s.officeBuildingId ? dataService.getFloorsByBuilding(s.officeBuildingId) : Promise.resolve([]),
          s.officeFloorId ? dataService.getRoomsByFloor(s.officeFloorId) : Promise.resolve([]),
        ]);
        if (cancelled) return;
        setDepartment(dept);
        setBuilding(bld);
        setFloor(flrs.find((f) => f.id === s.officeFloorId));
        setRoom(rms.find((r) => r.id === s.officeRoomId));
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [staffId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl p-4 space-y-4 animate-pulse" aria-label="Loading staff profile">
        <div className="h-5 w-16 rounded bg-elevated" />
        <div className="flex items-center gap-3">
          <div className="h-14 w-14 rounded-full bg-elevated" />
          <div className="space-y-2 flex-1">
            <div className="h-6 w-1/2 rounded bg-elevated" />
            <div className="h-4 w-1/3 rounded bg-elevated" />
          </div>
        </div>
        <div className="h-28 rounded-card bg-elevated" />
      </div>
    );
  }

  if (!member) {
    return (
      <div className="mx-auto max-w-2xl p-4">
        <EmptyState
          icon={User}
          title="Staff profile not available"
          description="This profile was not found or is not marked for public directory listing."
        >
          <Button variant="outline" onClick={() => navigate('/directory')}>
            <MessageText source={"Back to Directory"} /></Button>
        </EmptyState>
      </div>
    );
  }

  const officePath = building
    ? `/building/${building.id}${floor ? `?floor=${floor.id}${room ? `&room=${room.id}` : ''}` : ''}`
    : undefined;
  const officeRouteNodeId = room?.entranceNodeId;

  return (
    <div className="mx-auto max-w-2xl p-4 space-y-5">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 min-h-[44px] px-1 text-sm text-ink-secondary hover:text-ink-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" /> <MessageText source={"Back"} /></button>

      {/* Profile Header */}
      <div className="flex items-start gap-3.5">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-elevated border border-subtle overflow-hidden">
          {member.photoUrl ? (
            <img src={member.photoUrl} alt={member.name} className="h-full w-full object-cover" />
          ) : (
            <User className="h-7 w-7 text-ink-secondary" />
          )}
        </div>
        <div className="min-w-0 space-y-1.5">
          <h1 className="text-xl font-bold text-ink-primary">{member.name}</h1>
          <p className="text-sm text-ink-secondary">{member.designation}</p>
          <div className="flex flex-wrap items-center gap-2">
            <VerificationBadge status={member.verification.status} />
            {member.verification.updatedAt && (
              <span className="text-xs text-ink-muted flex items-center gap-1">
                <Calendar className="h-3 w-3" /> <MessageText source={"Updated"} afterSpace />{member.verification.updatedAt}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Department Link */}
      {department && (
        <Link
          to={`/department/${department.id}`}
          className="flex items-center gap-2.5 rounded-card border border-subtle bg-surface p-3 hover:bg-elevated transition-colors"
        >
          <GraduationCap className="h-4 w-4 text-atlas-accent shrink-0" />
          <span className="text-sm font-medium text-ink-primary">{department.officialName}</span>
          <Badge variant="department">{department.abbreviation}</Badge>
        </Link>
      )}

      {/* Office Location & Hours */}
      <Card className="space-y-3">
        <div className="flex items-start gap-2.5">
          <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-atlas-accent" />
          <div className="text-sm space-y-0.5">
            {building ? (
              <div>
                <Link to={officePath ?? `/building/${building.id}`} className="font-medium text-atlas-accent hover:underline">
                  {building.name}
                </Link>
                {floor && <span className="text-ink-muted"> · {floor.label}</span>}
                {room && (
                  <span className="text-ink-muted">
                    {' '}
                    · {room.roomNumber ? `Room ${room.roomNumber}` : room.name}
                  </span>
                )}
              </div>
            ) : (
              <HonestFallback message="Office room pending verification" />
            )}
            {member.officeLocationNote && (
              <p className="text-xs text-ink-muted">{member.officeLocationNote}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-ink-secondary">
          <Clock className="h-3.5 w-3.5 text-ink-muted shrink-0" />
          {member.officeHoursNote ? (
            <span>{member.officeHoursNote}</span>
          ) : (
            <HonestFallback message="Office hours not confirmed" />
          )}
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {officePath && (
            <Button className="min-h-[44px]" onClick={() => navigate(officePath)}>
              <Building2 className="h-4 w-4" /> <MessageText source={"Locate Office"} /></Button>
          )}
          {officeRouteNodeId && (
            <Button
              variant="outline"
              className="min-h-[44px]"
              onClick={() => navigate(serializeMapDirectionsUrl({ toNodeId: officeRouteNodeId }))}
            >
              <Navigation className="h-4 w-4" /> <MessageText source={"Get Directions"} /></Button>
          )}
          <ShareButton title={member.name} size="md" />
        </div>
      </Card>

      {/* Approved Institutional Contacts ONLY — never personal numbers */}
      <OfficialContactBlock
        officialEmail={member.officialEmail}
        officialPhone={member.approvedWorkPhone}
        fallbackEmail={department?.officialEmail}
        fallbackLabel={department ? `Email ${department.abbreviation} Department` : 'Email Department'}
        emptyMessage="Direct contact not published — contact department office"
      />

      {/* Specializations */}
      {member.specializations && member.specializations.length > 0 && (
        <Card className="space-y-2">
          <h2 className="text-sm font-semibold text-ink-primary"><MessageText source={"Specializations"} /></h2>
          <div className="flex flex-wrap gap-1.5">
            {member.specializations.map((spec) => (
              <Badge key={spec} variant="default">
                {spec}
              </Badge>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
