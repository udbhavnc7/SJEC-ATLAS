import { Link } from 'react-router-dom';
import { GraduationCap, MapPin } from 'lucide-react';
import type { Building, Department, Floor } from '@/types/atlas';
import { Badge } from '@/components/common/Badge';
import { VerificationBadge } from '@/components/common/VerificationBadge';

interface Props {
  department: Department;
  building?: Building;
  floor?: Floor;
}

export function DepartmentCard({ department, building, floor }: Props) {
  return (
    <Link
      to={`/department/${department.id}`}
      className="flex items-center gap-3 rounded-card border border-subtle bg-surface p-3 transition-colors hover:bg-elevated"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-elevated">
        <GraduationCap className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium text-ink-primary truncate">{department.officialName}</span>
          <Badge variant="department">{department.abbreviation}</Badge>
          <VerificationBadge status={department.verification.status} compact />
        </div>
        {(building || floor) && (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-muted truncate">
            <MapPin className="h-3 w-3 shrink-0" />
            {[building?.name, floor?.label].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>
    </Link>
  );
}
