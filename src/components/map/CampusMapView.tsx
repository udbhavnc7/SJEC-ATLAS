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
  const maxLat = 12.9122;
  const minLng = 74.8972;
  const maxLng = 74.9002;
  const pad = 70;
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
    for (const b of buildings) {
      const { x, y } = projectToSvg(b.center.lat, b.center.lng);
      result.push({ id: b.id, label: b.name, shortLabel: b.abbreviation, x, y, type: 'building' });
    }
    for (const p of filteredPlaces) {
      if (!p.coordinates) continue;
      const { x, y } = projectToSvg(p.coordinates.lat, p.coordinates.lng);
      result.push({ id: p.id, label: p.name, x, y, type: 'place', category: p.category });
    }
    return result;
  }, [buildings, filteredPlaces]);

  const gatePos = projectToSvg(12.9112, 74.8984);
  const plazaPos = projectToSvg(12.9104, 74.8986);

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
        <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#atlas-grid)" />

        {/* Campus boundary */}
        <rect
          x="36"
          y="36"
          width={VIEW_W - 72}
          height={VIEW_H - 72}
          rx="16"
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />

        {/* Schematic campus walkways */}
        <path
          d={`M ${gatePos.x} ${gatePos.y} L ${plazaPos.x} ${plazaPos.y}`}
          stroke="var(--border-subtle)"
          strokeWidth="4"
          strokeLinecap="round"
        />
        {buildings.map((b) => {
          const bp = projectToSvg(b.center.lat, b.center.lng);
          return (
            <line
              key={`path-${b.id}`}
              x1={plazaPos.x}
              y1={plazaPos.y}
              x2={bp.x}
              y2={bp.y}
              stroke="var(--border-subtle)"
              strokeWidth="2.5"
              strokeDasharray="4 4"
            />
          );
        })}

        {/* Main Gate & Central Plaza landmarks */}
        <g>
          <circle cx={gatePos.x} cy={gatePos.y} r="6" className="fill-atlas-confirmed/20 stroke-atlas-confirmed" strokeWidth="1.5" />
          <text x={gatePos.x} y={gatePos.y - 12} textAnchor="middle" className="fill-ink-secondary text-[10px] font-medium">
            SJEC Main Gate
          </text>
        </g>
        <g>
          <circle cx={plazaPos.x} cy={plazaPos.y} r="5" className="fill-ink-muted/20 stroke-ink-muted" strokeWidth="1" />
          <text x={plazaPos.x + 12} y={plazaPos.y + 3} className="fill-ink-muted text-[9px]">
            Central Plaza
          </text>
        </g>

        {/* Building footprints */}
        {markers
          .filter((m) => m.type === 'building')
          .map((m) => {
            const isSelected = m.id === selectedBuildingId;
            const matchCount = buildingCounts.get(m.id) ?? 0;
            const dimmed = selectedCategories.length > 0 && matchCount === 0;
            return (
              <g
                key={m.id}
                role="button"
                tabIndex={0}
                aria-label={`Building ${m.label}`}
                onClick={() => onSelectBuilding(m.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectBuilding(m.id);
                  }
                }}
                className={cn('cursor-pointer outline-none', dimmed && 'opacity-45')}
              >
                <rect
                  x={m.x - 48}
                  y={m.y - 26}
                  width="96"
                  height="52"
                  rx="8"
                  className={cn(
                    'transition-colors',
                    isSelected
                      ? 'fill-atlas-accent/20 stroke-atlas-accent stroke-2'
                      : 'fill-surface stroke-atlas-accent/55 hover:fill-atlas-accent/10'
                  )}
                  strokeWidth={isSelected ? 2.5 : 1.5}
                />
                <text x={m.x} y={m.y + 4} textAnchor="middle" className="fill-ink-primary text-[12px] font-semibold pointer-events-none">
                  {m.shortLabel ?? m.label}
                </text>
                {matchCount > 0 && (
                  <g transform={`translate(${m.x + 38}, ${m.y - 22})`}>
                    <circle r="10" className="fill-atlas-accent" />
                    <text y="3.5" textAnchor="middle" className="fill-white text-[10px] font-bold pointer-events-none">
                      {matchCount}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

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
                <text
                  x={m.x}
                  y={m.y + 26}
                  textAnchor="middle"
                  className="fill-ink-primary text-[10px] font-medium pointer-events-none"
                >
                  {m.label}
                </text>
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
          Schematic Campus View (Phase 1)
        </span>
        <div className="flex items-center gap-2 rounded-lg bg-surface/90 px-2.5 py-1 text-[10px] text-ink-muted backdrop-blur-sm border border-subtle">
          <Building2 className="h-3 w-3" /> Buildings
          <MapPin className="h-3 w-3 ml-1" /> Places
        </div>
      </div>
    </div>
  );
}
