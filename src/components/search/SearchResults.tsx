import { Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  DoorOpen,
  GraduationCap,
  MapPin,
  Navigation,
  User,
  Utensils,
  ShoppingBag,
  FlaskConical,
  Theater,
  Compass,
  type LucideIcon,
} from 'lucide-react';
import type { SearchResult } from '@/types/search';
import type { PlaceCategory } from '@/types/atlas';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { serializeMapDirectionsUrl } from '@/engines/mapping/urlState';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { MessageText } from '@/ui-v2/i18n';

const categoryIconMap: Record<PlaceCategory, LucideIcon> = {
  food: Utensils,
  shop: ShoppingBag,
  department: GraduationCap,
  lab: FlaskConical,
  classroom: DoorOpen,
  hall: Theater,
  facility: Compass,
  sports: MapPin,
  admin: Building2,
};

const entityIconMap: Record<SearchResult['entityType'], LucideIcon> = {
  place: MapPin,
  building: Building2,
  room: DoorOpen,
  department: GraduationCap,
  staff: User,
};

function getResultIcon(result: SearchResult): LucideIcon {
  if (result.category) return categoryIconMap[result.category];
  return entityIconMap[result.entityType];
}

interface Props {
  results: SearchResult[];
  onSelectResult?: (result: SearchResult) => void;
}

export function SearchResults({ results, onSelectResult }: Props) {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-2">
      {results.map((result) => {
        const Icon = getResultIcon(result);
        return (
          <div
            key={result.id}
            className="flex items-center gap-3 rounded-card border border-subtle bg-surface p-3 transition-colors hover:bg-elevated"
          >
            <Link
              to={result.canonicalPath}
              onClick={() => onSelectResult?.(result)}
              className="flex min-w-0 flex-1 items-center gap-3"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-elevated">
                <Icon className="h-5 w-5 text-ink-secondary" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-medium text-ink-primary truncate">{result.title}</span>
                  <VerificationBadge status={result.verificationStatus} compact />
                </div>
                <p className="mt-0.5 text-xs text-ink-muted truncate">{result.subtitle}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge variant="default" className="text-[10px] capitalize">
                    {result.entityType}
                  </Badge>
                  {result.buildingLabel && (
                    <span className="text-[11px] text-ink-secondary font-medium">
                      {result.buildingLabel}
                      {result.floorLabel ? ` · ${result.floorLabel}` : ''}
                    </span>
                  )}
                  {result.matchedBy === 'need_tag' && (
                    <span className="text-[10px] text-atlas-accent"><MessageText source={"Matched by need"} /></span>
                  )}
                  {result.matchedBy === 'alias' && (
                    <span className="text-[10px] text-atlas-accent"><MessageText source={"Alias match"} /></span>
                  )}
                </div>
              </div>
            </Link>
            {result.routeNodeId && (
              <Button
                variant="outline"
                size="sm"
                className="shrink-0 min-h-[44px]"
                aria-label={`Directions to ${result.title}`}
                onClick={() => {
                  onSelectResult?.(result);
                  navigate(serializeMapDirectionsUrl({ toNodeId: result.routeNodeId! }));
                }}
              >
                <Navigation className="h-4 w-4" />
                <span className="hidden sm:inline"><MessageText source={"Directions"} /></span>
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}
