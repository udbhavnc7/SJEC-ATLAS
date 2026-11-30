import { useNavigate } from 'react-router-dom';
import { DoorOpen, Eye, Layers, Navigation, ArrowUpDown, Accessibility, Bath } from 'lucide-react';
import type { Floor, Room } from '@/types/atlas';
import type { FloorElementKind, FloorShape3D, ParsedFloorLayout3D } from '@/engines/mapping/floorSvgTo3D';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { HonestFallback } from '@/components/common/HonestFallback';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { cn } from '@/lib/utils';
import { serializeMapDirectionsUrl } from '@/engines/mapping/urlState';
import { MessageText } from '@/ui-v2/i18n';

export const SHAPE_HEX: Record<string, string> = {
  lab: '#10B981',
  classroom: '#3B82F6',
  hall: '#A855F7',
  seminar_hall: '#A855F7',
  auditorium: '#EC4899',
  office: '#F59E0B',
  stairs: '#475569',
  elevator: '#6366F1',
  restroom: '#22C55E',
  corridor: '#94A3B8',
  entrance: '#2563EB',
  room: '#3B82F6',
};

export function getShapeColor(shape: FloorShape3D): string {
  if (shape.roomType && SHAPE_HEX[shape.roomType]) return SHAPE_HEX[shape.roomType];
  return SHAPE_HEX[shape.kind] ?? SHAPE_HEX.room;
}

interface Props {
  floor: Floor;
  layout: ParsedFloorLayout3D | null;
  rooms: Room[];
  selectedRoomId?: string;
  onSelectRoom: (roomId: string) => void;
}

function getKindIcon(kind: FloorElementKind) {
  switch (kind) {
    case 'stairs':
      return ArrowUpDown;
    case 'elevator':
      return Accessibility;
    case 'restroom':
      return Bath;
    default:
      return DoorOpen;
  }
}

export function FloorSpaceBreakdown({
  floor,
  layout,
  rooms,
  selectedRoomId,
  onSelectRoom,
}: Props) {
  const navigate = useNavigate();
  const isVerified = floor.verification.status === 'verified';

  const spaceItems = (layout?.shapes ?? []).filter(
    (s) => s.kind !== 'corridor' && s.kind !== 'entrance'
  );

  if (!floor.svgAssetPath) {
    return (
      <div className="space-y-3 rounded-card border border-dashed border-subtle bg-elevated/40 p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-ink-primary">{floor.label}</span>
          <VerificationBadge status={floor.verification.status} compact />
        </div>
        <HonestFallback message="Floor layout & room space pending physical campus survey" />
        {rooms.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <span className="text-[11px] font-medium text-ink-muted"><MessageText source={"Known rooms on this floor:"} /></span>
            {rooms.map((rm) => (
              <div
                key={rm.id}
                className="flex items-center justify-between rounded-lg border border-subtle bg-surface px-3 py-2 text-xs"
              >
                <span className="font-medium text-ink-primary">
                  {rm.roomNumber ? `${rm.roomNumber} · ` : ''}
                  {rm.name}
                </span>
                <Badge variant="lab" className="capitalize">
                  {rm.type.replace('_', ' ')}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-atlas-accent" />
          <span className="text-xs font-semibold text-ink-primary">
            <MessageText source={"Rooms &amp; Space ("} />{floor.label})
          </span>
        </div>
        {layout && (
          <span className="tabular-nums text-[11px] text-ink-muted">
            {isVerified ? `${layout.totalMappedRoomSqM} m²` : `~${layout.totalMappedRoomSqM} m² schematic`}
          </span>
        )}
      </div>

      {!isVerified && (
        <HonestFallback message="Schematic space proportions — awaiting measured survey" />
      )}

      {spaceItems.length > 0 && (
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-elevated gap-px" aria-hidden="true">
          {spaceItems.map((shape) => (
            <div
              key={shape.id}
              title={`${shape.label} (${shape.areaSharePct}%)`}
              style={{
                width: `${Math.max(3, shape.areaSharePct)}%`,
                backgroundColor: getShapeColor(shape),
              }}
            />
          ))}
        </div>
      )}

      <div className="space-y-2">
        {spaceItems.map((shape) => {
          const color = getShapeColor(shape);
          const matchedRoom = shape.roomId ? rooms.find((r) => r.id === shape.roomId) : undefined;
          const isSelected = Boolean(shape.roomId && shape.roomId === selectedRoomId);
          const Icon = getKindIcon(shape.kind);

          return (
            <div
              key={shape.id}
              onClick={() => {
                if (shape.roomId) onSelectRoom(shape.roomId);
              }}
              className={cn(
                'rounded-card border p-2.5 transition-colors',
                shape.roomId && 'cursor-pointer',
                isSelected
                  ? 'border-atlas-accent bg-atlas-accent/10'
                  : 'border-subtle bg-surface hover:bg-elevated/70'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-3 w-3 rounded-sm shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <Icon className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                  <span className="text-xs font-semibold text-ink-primary truncate">
                    {shape.label}
                  </span>
                </div>
                <span className="tabular-nums text-[11px] font-medium text-ink-secondary shrink-0">
                  {shape.widthMeters}×{shape.depthMeters}<MessageText source={"m ("} />{shape.areaSharePct}%)
                </span>
              </div>

              {/* Visual proportion bar */}
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.max(6, shape.areaSharePct)}%`,
                    backgroundColor: color,
                  }}
                />
              </div>

              {isSelected && matchedRoom && (
                <div className="mt-2.5 flex flex-wrap gap-2 border-t border-subtle/60 pt-2">
                  {matchedRoom.entranceNodeId && (
                    <Button
                      size="sm"
                      className="min-h-[38px]"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(serializeMapDirectionsUrl({ toNodeId: matchedRoom.entranceNodeId! }));
                      }}
                    >
                      <Navigation className="h-3.5 w-3.5" />{' '}
                      <MessageText source={"Navigate to Room"} /></Button>
                  )}
                  {matchedRoom.placeId && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-[38px]"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/place/${matchedRoom.placeId}`);
                      }}
                    >
                      <Eye className="h-3.5 w-3.5" /> <MessageText source={"Details"} /></Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
