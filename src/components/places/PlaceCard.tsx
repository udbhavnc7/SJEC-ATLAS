import { Link } from 'react-router-dom';
import {
  MapPin,
  Bookmark,
  BookmarkCheck,
  type LucideIcon,
  Utensils,
  ShoppingBag,
  GraduationCap,
  FlaskConical,
  Theater,
  Compass,
  Building2,
} from 'lucide-react';
import type { CampusPlace, PlaceCategory } from '@/types/atlas';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { HonestFallback } from '@/components/common/HonestFallback';
import { cn } from '@/lib/utils';
import { useLocale } from '@/ui-v2/i18n';
import { getLocalizedPlaceName } from '@/ui-v2/i18n/placeLocalization';

const catConfig: Record<PlaceCategory, { icon: LucideIcon; bg: string; text: string }> = {
  food: { icon: Utensils, bg: 'bg-orange-100 dark:bg-orange-950/40', text: 'text-orange-600 dark:text-orange-400' },
  shop: { icon: ShoppingBag, bg: 'bg-teal-100 dark:bg-teal-950/40', text: 'text-teal-600 dark:text-teal-400' },
  department: { icon: GraduationCap, bg: 'bg-rose-100 dark:bg-rose-950/40', text: 'text-rose-600 dark:text-rose-400' },
  lab: { icon: FlaskConical, bg: 'bg-violet-100 dark:bg-violet-950/40', text: 'text-violet-600 dark:text-violet-400' },
  classroom: { icon: GraduationCap, bg: 'bg-blue-100 dark:bg-blue-950/40', text: 'text-blue-600 dark:text-blue-400' },
  hall: { icon: Theater, bg: 'bg-pink-100 dark:bg-pink-950/40', text: 'text-pink-600 dark:text-pink-400' },
  facility: { icon: Compass, bg: 'bg-emerald-100 dark:bg-emerald-950/40', text: 'text-emerald-600 dark:text-emerald-400' },
  sports: { icon: MapPin, bg: 'bg-amber-100 dark:bg-amber-950/40', text: 'text-amber-600 dark:text-amber-400' },
  admin: { icon: Building2, bg: 'bg-slate-100 dark:bg-slate-800/40', text: 'text-slate-600 dark:text-slate-400' },
};

interface Props {
  place: CampusPlace;
  isSaved: boolean;
  onToggleSave: (e: React.MouseEvent) => void;
  compact?: boolean;
}

export function PlaceCard({ place, isSaved, onToggleSave, compact }: Props) {
  const { locale, translate } = useLocale();
  const cfg = catConfig[place.category];
  const Icon = cfg.icon;
  const displayName = getLocalizedPlaceName(place, locale);

  return (
    <Link
      to={`/place/${place.id}`}
      className={cn(
        'group flex items-center gap-3 rounded-card border border-subtle bg-surface transition-[transform,border-color,box-shadow] duration-150',
        'hover:border-atlas-accent/30 hover:shadow-sm hover:-translate-y-[1px]',
        compact ? 'p-2.5' : 'p-3.5'
      )}
    >
      <div
        className={cn(
          'flex shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105',
          compact ? 'h-9 w-9' : 'h-11 w-11',
          cfg.bg
        )}
      >
        <Icon className={cn('shrink-0', compact ? 'h-4 w-4' : 'h-5 w-5', cfg.text)} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1.5">
          <span className={cn('font-medium text-ink-primary leading-snug line-clamp-2', compact ? 'text-[13px]' : 'text-sm')}>
            {displayName}
          </span>
          <VerificationBadge status={place.verification.status} compact className="mt-0.5 shrink-0" />
        </div>
        <p className="mt-0.5 text-xs text-ink-muted truncate">
          {place.landmarkNote ?? place.shortDescription ?? place.category}
        </p>
        {!place.hoursConfirmed && <HonestFallback message="Hours not confirmed" className="mt-0.5" />}
      </div>
      <button
        type="button"
        onClick={onToggleSave}
        className={cn(
          'shrink-0 flex items-center justify-center rounded-xl transition-all',
          compact ? 'h-9 w-9' : 'h-11 w-11',
          'hover:bg-elevated active:scale-95'
        )}
        aria-label={translate(isSaved ? 'Remove from saved' : 'Save place')}
      >
        {isSaved ? (
          <BookmarkCheck className="h-[18px] w-[18px] text-atlas-accent" />
        ) : (
          <Bookmark className="h-[18px] w-[18px] text-ink-muted group-hover:text-ink-secondary" />
        )}
      </button>
    </Link>
  );
}
