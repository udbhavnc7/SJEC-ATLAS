import { Link } from 'react-router-dom';
import { MapPin, Bookmark, BookmarkCheck, type LucideIcon, Utensils, ShoppingBag, GraduationCap, FlaskConical, Theater, Compass, Building2 } from 'lucide-react';
import type { CampusPlace, PlaceCategory } from '@/types/atlas';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { HonestFallback } from '@/components/common/HonestFallback';
import { cn } from '@/lib/utils';

const catIcons: Record<PlaceCategory, LucideIcon> = {
  food: Utensils, shop: ShoppingBag, department: GraduationCap, lab: FlaskConical,
  classroom: GraduationCap, hall: Theater, facility: Compass, sports: MapPin, admin: Building2,
};

interface Props {
  place: CampusPlace;
  isSaved: boolean;
  onToggleSave: (e: React.MouseEvent) => void;
  compact?: boolean;
}

export function PlaceCard({ place, isSaved, onToggleSave, compact }: Props) {
  const Icon = catIcons[place.category];

  return (
    <Link
      to={`/place/${place.id}`}
      className={cn(
        'flex items-center gap-3 rounded-card border border-subtle bg-surface p-3 transition-colors hover:bg-elevated',
        compact && 'p-2.5'
      )}
    >
      <div className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
        'bg-elevated'
      )}>
        <Icon className="h-5 w-5 text-ink-secondary" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-medium text-ink-primary truncate">{place.name}</span>
          <VerificationBadge status={place.verification.status} compact className="shrink-0" />
        </div>
        <p className="mt-0.5 text-xs text-ink-muted truncate">
          {place.landmarkNote ?? place.shortDescription ?? place.category}
        </p>
        {!place.hoursConfirmed && (
          <HonestFallback message="Hours not confirmed" className="mt-0.5" />
        )}
      </div>
      <button
        type="button"
        onClick={onToggleSave}
        className="shrink-0 flex h-11 w-11 items-center justify-center rounded-lg hover:bg-elevated transition-colors"
        aria-label={isSaved ? 'Remove from saved' : 'Save place'}
      >
        {isSaved
          ? <BookmarkCheck className="h-4 w-4 text-atlas-accent" />
          : <Bookmark className="h-4 w-4 text-ink-muted" />}
      </button>
    </Link>
  );
}
