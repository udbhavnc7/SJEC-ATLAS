import { Link, useNavigate } from 'react-router-dom';
import { Eye, Navigation, X, DoorOpen, GraduationCap } from 'lucide-react';
import type { Department, Room } from '@/types/atlas';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { serializeMapDirectionsUrl } from '@/engines/mapping/urlState';
import { MessageText } from '@/ui-v2/i18n';

interface Props {
  room: Room;
  floorLabel?: string;
  department?: Department;
  onClose: () => void;
}

export function RoomPopover({ room, floorLabel, department, onClose }: Props) {
  const navigate = useNavigate();

  return (
    <Card className="space-y-3 border-atlas-accent/40">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <DoorOpen className="h-4 w-4 text-atlas-accent shrink-0" />
            <h3 className="text-sm font-semibold text-ink-primary truncate">
              {room.roomNumber ? `Room ${room.roomNumber} — ${room.name}` : room.name}
            </h3>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge variant="lab" className="capitalize">
              {room.type.replace('_', ' ')}
            </Badge>
            {floorLabel && <span className="text-xs text-ink-muted">{floorLabel}</span>}
            <VerificationBadge status={room.verification.status} compact />
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close room details"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink-primary"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {room.description && <p className="text-xs text-ink-secondary">{room.description}</p>}

      {department && (
        <Link
          to={`/department/${department.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-atlas-accent hover:underline"
        >
          <GraduationCap className="h-3.5 w-3.5" /> {department.officialName} ({department.abbreviation})
        </Link>
      )}

      <div className="flex flex-wrap gap-2">
        {room.entranceNodeId && (
          <Button
            size="sm"
            className="min-h-[44px]"
            onClick={() => navigate(serializeMapDirectionsUrl({ toNodeId: room.entranceNodeId! }))}
          >
            <Navigation className="h-4 w-4" /> <MessageText source={"Navigate to Room"} /></Button>
        )}
        {room.placeId && (
          <Link
            to={`/place/${room.placeId}`}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-subtle px-3 min-h-[44px] text-xs font-medium text-ink-primary hover:bg-elevated"
          >
            <Eye className="h-4 w-4" /> <MessageText source={"View Full Details"} /></Link>
        )}
      </div>
    </Card>
  );
}
