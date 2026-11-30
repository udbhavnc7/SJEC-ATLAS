import { useMemo, useState } from 'react';
import {
  MapPin,
  Building2,
  Utensils,
  ShoppingBag,
  GraduationCap,
  FlaskConical,
  Theater,
  Compass,
  Plus,
  Minus,
  LocateFixed,
  type LucideIcon,
} from 'lucide-react';
import type { Building, CampusPlace, PlaceCategory } from '@/types/atlas';
import { cn } from '@/lib/utils';
import { MessageText } from '@/ui-v2/i18n';

const categoryIcons: Record<PlaceCategory, LucideIcon> = {
  food: Utensils,
  shop: ShoppingBag,
  department: GraduationCap,
  lab: FlaskConical,
  classroom: GraduationCap,
  hall: Theater,
  facility: Compass,
  sports: MapPin,
  admin: Building2,
};

const categoryColors: Record<PlaceCategory, string> = {
  food: 'text-orange-600 dark:text-orange-400',
  shop: 'text-teal-600 dark:text-teal-400',
  department: 'text-indigo-600 dark:text-indigo-400',
  lab: 'text-violet-600 dark:text-violet-400',
  classroom: 'text-blue-600 dark:text-blue-400',
  hall: 'text-rose-600 dark:text-rose-400',
  facility: 'text-emerald-600 dark:text-emerald-400',
  sports: 'text-amber-600 dark:text-amber-400',
  admin: 'text-slate-600 dark:text-slate-400',
};

export interface CampusMapViewProps {
  buildings: Building[];
  places: CampusPlace[];
  selectedCategories: PlaceCategory[];
  selectedPlaceId?: string;
  selectedBuildingId?: string;
  onSelectPlace: (placeId: string) => void;
  onSelectBuilding: (buildingId: string) => void;
  className?: string;
}

interface MarkerData {
  id: string;
  label: string;
  shortLabel?: string;
  x: number;
  y: number;
  type: 'building' | 'place';
  category?: PlaceCategory;
}

const VIEW_W = 800;
const VIEW_H = 520;

function projectToSvg(lat: number, lng: number): { x: number; y: number } {
  const minLat = 12.9088;
  const maxLat = 12.9135;
  const minLng = 74.8970;
  const maxLng = 74.9016;
  const pad = 42;
  const x = pad + ((lng - minLng) / (maxLng - minLng)) * (VIEW_W - 2 * pad);
  const y = pad + ((maxLat - lat) / (maxLat - minLat)) * (VIEW_H - 2 * pad);
  return { x, y };
}

export function CampusMapView({
  buildings,
  places,
  selectedCategories,
  selectedPlaceId,
  selectedBuildingId,
  onSelectPlace,
  onSelectBuilding,
  className,
}: CampusMapViewProps) {
  const [zoom, setZoom] = useState(1);
  const visibleBuildings = useMemo(
    () => buildings.filter((b) => b.id !== 'bld-depot'),
    [buildings]
  );

  const filteredPlaces = useMemo(() => {
    if (selectedCategories.length === 0) return places;
    return places.filter((p) => selectedCategories.includes(p.category));
  }, [places, selectedCategories]);

  const buildingCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of filteredPlaces) {
      if (p.buildingId) {
        counts.set(p.buildingId, (counts.get(p.buildingId) ?? 0) + 1);
      }
    }
    return counts;
  }, [filteredPlaces]);

  const markers = useMemo<MarkerData[]>(() => {
    const result: MarkerData[] = [];
    for (const b of visibleBuildings) {
      const { x, y } = projectToSvg(b.center.lat, b.center.lng);
      result.push({ id: b.id, label: b.name, shortLabel: b.abbreviation, x, y, type: 'building' });
    }
    for (const p of filteredPlaces) {
      if (!p.coordinates) continue;
      const { x, y } = projectToSvg(p.coordinates.lat, p.coordinates.lng);
      result.push({ id: p.id, label: p.name, x, y, type: 'place', category: p.category });
    }
    return result;
  }, [visibleBuildings, filteredPlaces]);

  const gatePos = projectToSvg(12.9112, 74.8984);
  const plazaPos = projectToSvg(12.9104, 74.8986);
  const stationeryGatePos = projectToSvg(12.91054, 74.89746);
  const substationPos = projectToSvg(12.912552, 74.89952);
  const labelPositions = useMemo(() => {
    const placed: Array<{ id: string; x: number; y: number; width: number }> = [];
    const candidates = [[0,-30],[42,0],[-42,0],[0,31],[40,-27],[-40,-27],[40,27],[-40,27],[0,-51],[0,52]];
    const sorted = [...visibleBuildings]
      .sort((a,b) => Number(b.id === selectedBuildingId) - Number(a.id === selectedBuildingId));
    for (const b of sorted) {
      const center = projectToSvg(b.center.lat, b.center.lng);
      const width = Math.max(46, b.abbreviation.length * 6.2);
      let best = { x: center.x, y: center.y + 21 };
      let bestCollisions = Number.POSITIVE_INFINITY;
      for (const [dx,dy] of candidates) {
        const x = center.x + dx;
        const y = center.y + dy;
        const outside = x - width / 2 < 36 || x + width / 2 > VIEW_W - 36 || y < 34 || y > VIEW_H - 32;
        const collisions = placed.filter((p) => Math.abs(x-p.x) < (width+p.width)/2+5 && Math.abs(y-p.y) < 22).length + (outside ? 50 : 0);
        if (collisions < bestCollisions) { best = { x, y }; bestCollisions = collisions; }
        if (collisions === 0) break;
      }
      placed.push({ id: b.id, ...best, width });
    }
    return new Map(placed.map((p) => [p.id, p]));
  }, [visibleBuildings, selectedBuildingId]);

  const vbW = VIEW_W / zoom;
  const vbH = VIEW_H / zoom;
  const vbX = (VIEW_W - vbW) / 2;
  const vbY = (VIEW_H - vbH) / 2;

  return (
    <div className={cn('relative w-full h-full min-h-[320px] overflow-hidden rounded-card border border-subtle bg-elevated', className)}>
      <svg
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        className="w-full h-full select-none"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="SJEC Campus Schematic Map"
      >
        {/* Subtle campus grid */}
        <defs>
          <pattern id="atlas-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="var(--border-subtle)" strokeWidth="0.5" opacity="0.45" />
          </pattern>
        </defs>
        {/* Soft meadow & botanical campus lawn background */}
        <rect x="0" y="0" width={VIEW_W} height={VIEW_H} className="fill-emerald-50/70 dark:fill-emerald-950/30" />
        <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#atlas-grid)" />

        {/* Campus greenery boundary, Sports Ground & Josarena Amphitheatre */}
        <rect
          x="28"
          y="24"
          width={VIEW_W - 56}
          height={VIEW_H - 48}
          rx="18"
          className="fill-emerald-100/55 dark:fill-emerald-900/20 stroke-emerald-400/50"
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />
        {(() => {
          const track = projectToSvg(12.91036, 74.90098);
          const amphi = projectToSvg(12.911408, 74.899424);
          const bb = projectToSvg(12.91032, 74.89897);
          return (
            <g className="pointer-events-none">
              <ellipse cx={track.x} cy={track.y} rx="64" ry="52" className="fill-orange-600/35 stroke-orange-700/50" strokeWidth="2" />
              <ellipse cx={track.x} cy={track.y} rx="52" ry="40" className="fill-emerald-500/55 stroke-white/80" strokeWidth="1.5" />
              <text x={track.x} y={track.y + 3} textAnchor="middle" className="fill-emerald-950 dark:fill-emerald-100 text-[9px] font-semibold">
                <MessageText source={"Sports Ground"} /></text>
              <circle cx={amphi.x} cy={amphi.y} r="18" className="fill-stone-50/95 dark:fill-stone-200/90 stroke-stone-500/80" strokeWidth="1.5" />
              <circle cx={amphi.x} cy={amphi.y} r="13.5" fill="none" stroke="#A8A29E" strokeWidth="0.8" opacity="0.9" />
              <circle cx={amphi.x} cy={amphi.y} r="9" fill="none" stroke="#A8A29E" strokeWidth="0.8" opacity="0.85" />
              <rect x={amphi.x - 4} y={amphi.y - 1.6} width="8" height="3.2" rx="0.8" fill="#B9B3A8" />
              <text x={amphi.x} y={amphi.y - 22} textAnchor="middle" className="fill-ink-secondary text-[8.5px] font-medium">
                <MessageText source={"Josarena"} /></text>
              <rect x={bb.x - 16} y={bb.y - 12} width="32" height="24" rx="4" className="fill-amber-200/70 stroke-orange-600/60" strokeWidth="1.2" />
            </g>
          );
        })()}

        {/* Clean access spine and small gate markers */}
        <path d={`M ${gatePos.x} ${gatePos.y} L ${plazaPos.x} ${plazaPos.y}`} stroke="var(--border-subtle)" strokeWidth="3" strokeLinecap="round" />

        {/* Main Gate & Central Plaza landmarks */}
        <g>
          <circle cx={gatePos.x} cy={gatePos.y} r="6" className="fill-atlas-confirmed/20 stroke-atlas-confirmed" strokeWidth="1.5" />
          <path d={`M ${gatePos.x - 12} ${gatePos.y - 2} v-9 q0-5 5-5 h14 q5 0 5 5 v9`} fill="none" stroke="#9a5527" strokeWidth="3" strokeLinecap="round" />
          <rect x={gatePos.x - 37} y={gatePos.y - 31} width="74" height="15" rx="7" className="fill-surface stroke-subtle" />
          <text x={gatePos.x} y={gatePos.y - 20} textAnchor="middle" className="fill-ink-primary text-[8px] font-semibold"><MessageText source={"MAIN GATE"} /></text>
        </g>
        <g aria-label="Campus Stationery Shop gate">
          <path d={`M ${stationeryGatePos.x - 9} ${stationeryGatePos.y - 8} v16 M ${stationeryGatePos.x + 9} ${stationeryGatePos.y - 8} v16 M ${stationeryGatePos.x - 9} ${stationeryGatePos.y - 4} h18`} fill="none" stroke="#52655a" strokeWidth="2" strokeLinecap="round" />
          <circle cx={stationeryGatePos.x} cy={stationeryGatePos.y + 12} r="2.5" className="fill-atlas-confirmed" />
        </g>
        <g>
          <circle cx={plazaPos.x} cy={plazaPos.y} r="5" className="fill-ink-muted/20 stroke-ink-muted" strokeWidth="1" />
          <text x={plazaPos.x + 12} y={plazaPos.y + 3} className="fill-ink-muted text-[9px]">
            <MessageText source={"Central Plaza"} /></text>
        </g>

        {/* Building footprints (exact OSM polygons when present) */}
        {visibleBuildings.map((b) => {
          const isSelected = b.id === selectedBuildingId;
          const matchCount = buildingCounts.get(b.id) ?? 0;
          const dimmed = selectedCategories.length > 0 && matchCount === 0;
          const ctr = projectToSvg(b.center.lat, b.center.lng);
          const polyPts = b.footprintPolygon?.length
            ? b.footprintPolygon.map((p) => {
                const pt = projectToSvg(p.lat, p.lng);
                return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
              }).join(' ')
            : null;
          const labelPos = labelPositions.get(b.id) ?? { x: ctr.x, y: ctr.y + 21, width: Math.max(46, b.abbreviation.length * 6.2) };
          return (
            <g
              key={b.id}
              role="button"
              tabIndex={0}
              aria-label={`Building ${b.name}`}
              onClick={() => onSelectBuilding(b.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectBuilding(b.id);
                }
              }}
              className={cn('cursor-pointer outline-none', dimmed && 'opacity-45')}
            >
              {polyPts ? (
                <polygon
                  points={polyPts}
                  className={cn(
                    'transition-colors',
                    isSelected
                      ? 'fill-atlas-accent/35 stroke-atlas-accent'
                      : b.hasIndoorMap
                      ? 'fill-amber-900/15 stroke-amber-800 hover:fill-atlas-accent/25'
                      : 'fill-surface stroke-slate-500 hover:fill-atlas-accent/15'
                  )}
                  strokeWidth={isSelected ? 2.5 : 1.5}
                />
              ) : (
                <rect
                  x={ctr.x - 24}
                  y={ctr.y - 14}
                  width="48"
                  height="28"
                  rx="6"
                  className={cn(
                    'transition-colors',
                    isSelected
                      ? 'fill-atlas-accent/25 stroke-atlas-accent'
                      : 'fill-surface stroke-atlas-accent/55 hover:fill-atlas-accent/10'
                  )}
                  strokeWidth={isSelected ? 2.5 : 1.5}
                />
              )}
              {(
                <g className="pointer-events-none">
                  {(Math.abs(labelPos.x - ctr.x) > 8 || Math.abs(labelPos.y - ctr.y - 21) > 8) && <line x1={ctr.x} y1={ctr.y + 6} x2={labelPos.x} y2={labelPos.y - 9} stroke="#64748b" strokeWidth="1" opacity="0.65" />}
                  {b.id === 'bld-main-gate' ? (
                    <path d={`M ${ctr.x - 13} ${ctr.y + 8} v-11 q0-6 6-6 h14 q6 0 6 6 v11`} fill="none" stroke="#9a5527" strokeWidth="3" strokeLinecap="round" />
                  ) : null}
                  {b.id === 'bld-scholars-a' || b.id === 'bld-scholars-b' ? (
                    <rect x={labelPos.x - labelPos.width / 2} y={labelPos.y - 9} width={labelPos.width} height="17" rx="8" className="fill-surface stroke-subtle" strokeWidth="1" />
                  ) : (
                    <rect x={labelPos.x - labelPos.width / 2} y={labelPos.y - 9} width={labelPos.width} height="17" rx="8" className="fill-surface stroke-subtle" strokeWidth="1" />
                  )}
                  <text x={labelPos.x} y={labelPos.y + 2} textAnchor="middle" className="fill-ink-primary text-[8.5px] font-bold">{b.abbreviation}</text>
                </g>
              )}
              {matchCount > 0 && (
                <g transform={`translate(${ctr.x + 18}, ${ctr.y - 12})`}>
                  <circle r="8" className="fill-atlas-accent" />
                  <text y="3" textAnchor="middle" className="fill-white text-[9px] font-bold pointer-events-none">
                    {matchCount}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Nearby open parking is drawn at twice the substation footprint. */}
        <g className="pointer-events-none">
          <rect x={substationPos.x + 70} y={substationPos.y - 17.5} width="52" height="35" rx="3" className="fill-slate-300/60 stroke-slate-500 dark:fill-slate-700/50" strokeWidth="1.5" />
          <path d={`M ${substationPos.x + 79} ${substationPos.y - 13} v27 M ${substationPos.x + 88} ${substationPos.y - 13} v27 M ${substationPos.x + 97} ${substationPos.y - 13} v27 M ${substationPos.x + 106} ${substationPos.y - 13} v27 M ${substationPos.x + 115} ${substationPos.y - 13} v27`} stroke="#64748b" strokeWidth="1" strokeDasharray="3 3" />
          <rect x={substationPos.x + 65} y={substationPos.y + 20} width="62" height="15" rx="7" className="fill-surface stroke-subtle" />
          <text x={substationPos.x + 96} y={substationPos.y + 31} textAnchor="middle" className="fill-ink-primary text-[8px] font-semibold"><MessageText source={"PARKING · 2×"} /></text>
        </g>

        {/* Outdoor place markers */}
        {markers
          .filter((m) => m.type === 'place')
          .map((m) => {
            const Icon = m.category ? categoryIcons[m.category] : MapPin;
            const color = m.category ? categoryColors[m.category] : '';
            const isSelected = m.id === selectedPlaceId;
            return (
              <g
                key={m.id}
                role="button"
                tabIndex={0}
                aria-label={m.label}
                onClick={() => onSelectPlace(m.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectPlace(m.id);
                  }
                }}
                className="cursor-pointer outline-none"
              >
                <circle
                  cx={m.x}
                  cy={m.y}
                  r={isSelected ? 18 : 14}
                  className={cn(
                    'transition-all',
                    isSelected
                      ? 'fill-atlas-accent/20 stroke-atlas-accent'
                      : 'fill-surface stroke-subtle hover:stroke-atlas-accent'
                  )}
                  strokeWidth={isSelected ? 2.5 : 1.5}
                />
                <foreignObject x={m.x - 8} y={m.y - 8} width="16" height="16" className="pointer-events-none">
                  <div className="flex h-full w-full items-center justify-center">
                    <Icon className={cn('h-4 w-4', color)} />
                  </div>
                </foreignObject>
                {isSelected && <text x={m.x} y={m.y + 27} textAnchor="middle" className="fill-ink-primary text-[9px] font-semibold pointer-events-none">{m.label}</text>}
              </g>
            );
          })}
      </svg>

      {/* Map zoom / recenter controls */}
      <div className="absolute right-3 bottom-11 flex flex-col gap-1.5 z-10">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2, +(z + 0.25).toFixed(2)))}
          aria-label="Zoom in map"
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-subtle bg-surface/95 text-ink-primary shadow-sm backdrop-blur-sm hover:bg-elevated"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
          aria-label="Zoom out map"
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-subtle bg-surface/95 text-ink-primary shadow-sm backdrop-blur-sm hover:bg-elevated"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          aria-label="Recenter campus map"
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-subtle bg-surface/95 text-ink-primary shadow-sm backdrop-blur-sm hover:bg-elevated"
        >
          <LocateFixed className="h-4 w-4" />
        </button>
      </div>

      {/* Schematic badge & legend */}
      <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between pointer-events-none">
        <span className="rounded-md bg-surface/90 px-2 py-1 text-[10px] text-ink-muted border border-subtle backdrop-blur-sm">
          <MessageText source={"Schematic Campus View (Phase 1)"} /></span>
        <div className="flex items-center gap-2 rounded-lg bg-surface/90 px-2.5 py-1 text-[10px] text-ink-muted backdrop-blur-sm border border-subtle">
          <Building2 className="h-3 w-3" /> <MessageText source={"Buildings"} /><MapPin className="h-3 w-3 ml-1" /> <MessageText source={"Places"} /></div>
      </div>
    </div>
  );
}
