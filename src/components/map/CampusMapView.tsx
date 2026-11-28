import { useMemo } from 'react';
import { MapPin, Building2, Coffee, ShoppingBag, GraduationCap, FlaskConical, Theater, Wrench, type LucideIcon } from 'lucide-react';
import type { Building, CampusPlace, PlaceCategory } from '@/types/atlas';
import { cn } from '@/lib/utils';

const categoryIcons: Record<PlaceCategory, LucideIcon> = {
  food: Coffee,
  shop: ShoppingBag,
  department: GraduationCap,
  lab: FlaskConical,
  classroom: GraduationCap,
  hall: Theater,
  facility: Wrench,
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

interface Props {
  buildings: Building[];
  places: CampusPlace[];
  selectedCategories: PlaceCategory[];
  selectedPlaceId?: string;
  onSelectPlace: (placeId: string) => void;
  onSelectBuilding: (buildingId: string) => void;
}

interface MarkerData {
  id: string;
  label: string;
  x: number;
  y: number;
  type: 'building' | 'place';
  category?: PlaceCategory;
}

// Map SJEC campus coordinates to SVG schematic positions
function projectToSvg(lat: number, lng: number, viewW: number, viewH: number): { x: number; y: number } {
  const minLat = 12.908, maxLat = 12.913;
  const minLng = 74.896, maxLng = 74.901;
  const pad = 40;
  const x = pad + ((lng - minLng) / (maxLng - minLng)) * (viewW - 2 * pad);
  const y = pad + ((maxLat - lat) / (maxLat - minLat)) * (viewH - 2 * pad);
  return { x, y };
}

export function CampusMapView({ buildings, places, selectedCategories, selectedPlaceId, onSelectPlace, onSelectBuilding }: Props) {
  const W = 800, H = 500;

  const filteredPlaces = useMemo(() => {
    if (selectedCategories.length === 0) return places;
    return places.filter(p => selectedCategories.includes(p.category));
  }, [places, selectedCategories]);

  const markers = useMemo<MarkerData[]>(() => {
    const result: MarkerData[] = [];
    for (const b of buildings) {
      const { x, y } = projectToSvg(b.center.lat, b.center.lng, W, H);
      result.push({ id: b.id, label: b.abbreviation, x, y, type: 'building' });
    }
    for (const p of filteredPlaces) {
      if (!p.coordinates) continue;
      const { x, y } = projectToSvg(p.coordinates.lat, p.coordinates.lng, W, H);
      result.push({ id: p.id, label: p.name, x, y, type: 'place', category: p.category });
    }
    return result;
  }, [buildings, filteredPlaces]);

  return (
    <div className="relative w-full overflow-hidden rounded-card border border-subtle bg-elevated">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="SJEC Campus Schematic Map">
        {/* Campus boundary */}
        <rect x="20" y="20" width={W - 40} height={H - 40} rx="12" fill="none" stroke="var(--border-subtle)" strokeWidth="1" strokeDasharray="4 4" />

        {/* Road/path sketch lines */}
        <line x1="400" y1="40" x2="400" y2="460" stroke="var(--border-subtle)" strokeWidth="2" opacity="0.5" />
        <line x1="40" y1="250" x2="760" y2="250" stroke="var(--border-subtle)" strokeWidth="2" opacity="0.5" />

        {/* Building footprints */}
        {markers.filter(m => m.type === 'building').map(m => (
          <g key={m.id} onClick={() => onSelectBuilding(m.id)} className="cursor-pointer">
            <rect
              x={m.x - 40} y={m.y - 25} width="80" height="50" rx="6"
              className="fill-elevated stroke-atlas-accent/60 hover:fill-atlas-accent/10 transition-colors"
              strokeWidth="1.5"
            />
            <text x={m.x} y={m.y + 4} textAnchor="middle" className="fill-ink-primary text-[11px] font-semibold pointer-events-none">
              {m.label}
            </text>
          </g>
        ))}

        {/* Place markers */}
        {markers.filter(m => m.type === 'place').map(m => {
          const Icon = m.category ? categoryIcons[m.category] : MapPin;
          const color = m.category ? categoryColors[m.category] : '';
          const isSelected = m.id === selectedPlaceId;
          return (
            <g key={m.id} onClick={() => onSelectPlace(m.id)} className="cursor-pointer">
              <circle
                cx={m.x} cy={m.y} r={isSelected ? 16 : 12}
                className={cn(
                  'transition-all',
                  isSelected
                    ? 'fill-atlas-accent/20 stroke-atlas-accent stroke-2'
                    : 'fill-surface stroke-subtle stroke-1 hover:stroke-atlas-accent'
                )}
              />
              <foreignObject x={m.x - 8} y={m.y - 8} width="16" height="16" className="pointer-events-none">
                <div className="flex items-center justify-center">
                  <Icon className={cn('h-4 w-4', color)} />
                </div>
              </foreignObject>
            </g>
          );
        })}
      </svg>

      {/* Legend */}
      <div className="absolute bottom-2 right-2 flex items-center gap-2 rounded-lg bg-surface/90 px-2.5 py-1.5 text-[10px] text-ink-muted backdrop-blur-sm border border-subtle">
        <Building2 className="h-3 w-3" /> Buildings
        <MapPin className="h-3 w-3 ml-1" /> Places
      </div>
    </div>
  );
}
