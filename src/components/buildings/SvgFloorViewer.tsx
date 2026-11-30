import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Plus, Minus, RotateCcw, Layers } from 'lucide-react';
import type { Floor, Room } from '@/types/atlas';
import { HonestFallback } from '@/components/common/HonestFallback';
import { cn, resolvePublicAssetUrl } from '@/lib/utils';
import { MessageText } from '@/ui-v2/i18n';

interface Props {
  floor: Floor;
  rooms: Room[];
  selectedRoomId?: string;
  onSelectRoom: (roomId: string) => void;
  overlayContent?: ReactNode;
}

export function SvgFloorViewer({
  floor,
  rooms,
  selectedRoomId,
  onSelectRoom,
  overlayContent,
}: Props) {
  const [svgMarkup, setSvgMarkup] = useState<string | null>(null);
  const [svgError, setSvgError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; startZoom: number } | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const containerRef = useRef<HTMLDivElement>(null);

  const vbWidth = floor.svgViewBox?.width ?? 800;
  const vbHeight = floor.svgViewBox?.height ?? 500;

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    if (!floor.svgAssetPath) {
      setSvgMarkup(null);
      setSvgError(false);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setSvgError(false);

    fetch(resolvePublicAssetUrl(floor.svgAssetPath))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (cancelled) return;
        setSvgMarkup(text);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setSvgMarkup(null);
        setSvgError(true);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [floor.id, floor.svgAssetPath]);

  // Auto-focus & highlight selected room when deep-linked or tapped
  const selectedRoom = rooms.find((r) => r.id === selectedRoomId);
  useEffect(() => {
    if (selectedRoom?.svgCenter && svgMarkup) {
      const targetZoom = 1.45;
      const offsetX = ((vbWidth / 2 - selectedRoom.svgCenter.x) / vbWidth) * 320;
      const offsetY = ((vbHeight / 2 - selectedRoom.svgCenter.y) / vbHeight) * 200;
      setZoom(targetZoom);
      setPan({ x: offsetX, y: offsetY });
    }
  }, [selectedRoomId, selectedRoom?.svgCenter, svgMarkup, vbWidth, vbHeight]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const roomEls = root.querySelectorAll<SVGElement>('[data-room-id]');
    roomEls.forEach((el) => {
      const id = el.getAttribute('data-room-id');
      const isSelected = id === selectedRoomId;
      el.style.strokeWidth = isSelected ? '4' : '2';
      el.style.filter = isSelected ? 'drop-shadow(0 0 8px rgba(37, 99, 235, 0.55))' : '';
    });
  }, [svgMarkup, selectedRoomId]);

  const handleSvgClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const roomEl = target?.closest?.('[data-room-id]');
    if (roomEl) {
      const roomId = roomEl.getAttribute('data-room-id');
      if (roomId) onSelectRoom(roomId);
    }
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  if (!floor.svgAssetPath) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-card border border-dashed border-subtle bg-elevated/40 p-8 text-center">
        <Layers className="h-8 w-8 text-ink-muted/50" />
        <p className="text-sm font-medium text-ink-primary">{floor.label} <MessageText source={"— Floor plan not yet surveyed"} /></p>
        <HonestFallback message="Indoor SVG floor plan pending physical campus survey" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        className="relative overflow-hidden rounded-card border border-subtle bg-elevated min-h-[260px] sm:min-h-[340px] touch-none"
        onWheel={(e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.15 : -0.15;
          setZoom((z) => Math.min(2.5, Math.max(0.75, +(z + delta).toFixed(2))));
        }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement)?.closest?.('[data-room-id], button')) return;
          pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointersRef.current.size === 2) {
            const pts = Array.from(pointersRef.current.values());
            pinchRef.current = {
              dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
              startZoom: zoom,
            };
            dragRef.current.active = false;
          } else {
            dragRef.current = {
              active: true,
              startX: e.clientX,
              startY: e.clientY,
              origX: pan.x,
              origY: pan.y,
            };
          }
        }}
        onPointerMove={(e) => {
          if (pointersRef.current.has(e.pointerId)) {
            pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }
          if (pointersRef.current.size === 2 && pinchRef.current) {
            const pts = Array.from(pointersRef.current.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            if (pinchRef.current.dist > 0) {
              const nextZoom = pinchRef.current.startZoom * (dist / pinchRef.current.dist);
              setZoom(Math.min(2.5, Math.max(0.75, +nextZoom.toFixed(2))));
            }
            return;
          }
          if (!dragRef.current.active) return;
          setPan({
            x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
            y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
          });
        }}
        onPointerUp={(e) => {
          pointersRef.current.delete(e.pointerId);
          if (pointersRef.current.size < 2) pinchRef.current = null;
          dragRef.current.active = false;
        }}
        onPointerCancel={(e) => {
          pointersRef.current.delete(e.pointerId);
          pinchRef.current = null;
          dragRef.current.active = false;
        }}
        onPointerLeave={() => {
          dragRef.current.active = false;
        }}
      >
        {loading ? (
          <div className="flex h-[280px] items-center justify-center text-xs text-ink-muted animate-pulse">
            <MessageText source={"Loading floor plan…"} /></div>
        ) : svgError || !svgMarkup ? (
          <div className="flex h-[280px] flex-col items-center justify-center gap-2 p-6 text-center">
            <HonestFallback message="Unable to load floor plan SVG" />
          </div>
        ) : (
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
            }}
            className="relative w-full transition-transform duration-150"
          >
            <div
              ref={containerRef}
              onClick={handleSvgClick}
              className="w-full [&_svg]:w-full [&_svg]:h-auto"
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
            {/* Dynamic React Overlay SVG in exact floor viewBox space */}
            <svg
              viewBox={`0 0 ${vbWidth} ${vbHeight}`}
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              <g id="layer-route-overlay">
                {selectedRoom?.svgCenter && (
                  <g>
                    <circle
                      cx={selectedRoom.svgCenter.x}
                      cy={selectedRoom.svgCenter.y}
                      r="16"
                      fill="rgba(37, 99, 235, 0.16)"
                      stroke="#2563EB"
                      strokeWidth="2.5"
                    />
                    <circle
                      cx={selectedRoom.svgCenter.x}
                      cy={selectedRoom.svgCenter.y}
                      r="5"
                      fill="#2563EB"
                    />
                  </g>
                )}
                {overlayContent}
              </g>
            </svg>
          </div>
        )}

        {/* Zoom / Fit Controls */}
        <div className="absolute right-2.5 bottom-2.5 flex flex-col gap-1.5 z-10">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
            aria-label="Zoom in floor plan"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-subtle bg-surface/95 text-ink-primary shadow-sm hover:bg-elevated"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
            aria-label="Zoom out floor plan"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-subtle bg-surface/95 text-ink-primary shadow-sm hover:bg-elevated"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label="Fit floor plan to screen"
            title="Fit to screen"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-subtle bg-surface/95 text-ink-primary shadow-sm hover:bg-elevated"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Visual Legend */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-subtle bg-surface px-3 py-2 text-[11px] text-ink-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#EDE9FE] border border-[#7C3AED]" /> <MessageText source={"Labs / Rooms"} /></span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#FFE4E6] border border-[#E11D48]" /> <MessageText source={"Halls"} /></span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#E2E8F0]" /> <MessageText source={"Corridors"} /></span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#DBEAFE] border border-[#2563EB]" /> <MessageText source={"Stairs"} /></span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#EDE9FE] border border-[#7C3AED]" /> <MessageText source={"Elevators"} /></span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#DCFCE7] border border-[#16A34A]" /> <MessageText source={"Restrooms"} /></span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#2563EB]" /> <MessageText source={"Exits"} /></span>
      </div>

      {/* Accessible Room Chips */}
      {rooms.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-ink-muted"><MessageText source={"Rooms on"} afterSpace />{floor.label}</p>
          <div className="flex flex-wrap gap-2">
            {rooms.map((rm) => {
              const active = rm.id === selectedRoomId;
              return (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => onSelectRoom(rm.id)}
                  className={cn(
                    'rounded-lg border px-3 min-h-[44px] text-xs font-medium transition-colors',
                    active
                      ? 'border-atlas-accent bg-atlas-accent/10 text-atlas-accent'
                      : 'border-subtle bg-surface text-ink-primary hover:bg-elevated'
                  )}
                >
                  {rm.roomNumber ? `${rm.roomNumber} · ` : ''}
                  {rm.name}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
