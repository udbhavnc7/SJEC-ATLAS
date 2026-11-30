import { Link } from 'react-router-dom';
import { User, MapPin } from 'lucide-react';
import type { Building, Department, Floor, StaffMember } from '@/types/atlas';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { Badge } from '@/components/common/Badge';
import { MessageText } from '@/ui-v2/i18n';

interface Props {
  staff: StaffMember;
  department?: Department;
  building?: Building;
  floor?: Floor;
  isHod?: boolean;
}

export function StaffCard({ staff, department, building, floor, isHod }: Props) {
  const locationParts = [building?.abbreviation, floor?.label].filter(Boolean).join(' · ');

  return (
    <Link
      to={`/staff/${staff.id}`}
      className="flex items-center gap-3 rounded-card border border-subtle bg-surface p-3 transition-colors hover:bg-elevated"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-elevated">
        <User className="h-5 w-5 text-ink-secondary" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium text-ink-primary truncate">{staff.name}</span>
          {isHod && <Badge variant="department"><MessageText source={"HOD"} /></Badge>}
          <VerificationBadge status={staff.verification.status} compact />
        </div>
        <p className="mt-0.5 text-xs text-ink-secondary truncate">
          {staff.designation}
          {department ? ` · ${department.abbreviation}` : ''}
        </p>
        {(locationParts || staff.officeLocationNote) && (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-muted truncate">
            <MapPin className="h-3 w-3 shrink-0" />
            {locationParts || staff.officeLocationNote}
          </p>
        )}
      </div>
    </Link>
  );
}
