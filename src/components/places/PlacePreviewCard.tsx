import { useNavigate } from 'react-router-dom';
import { Navigation, Eye, Bookmark, BookmarkCheck, MapPin } from 'lucide-react';
import type { CampusPlace } from '@/types/atlas';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { ShareButton } from '@/components/common/ShareButton';
import { HonestFallback } from '@/components/common/HonestFallback';
import { resolvePublicAssetUrl } from '@/lib/utils';
import { serializeMapDirectionsUrl } from '@/engines/mapping/urlState';
import { MessageText, useLocale } from '@/ui-v2/i18n';
import { getLocalizedPlaceName } from '@/ui-v2/i18n/placeLocalization';

interface Props {
  place: CampusPlace;
  isSaved: boolean;
  startNodeId?: string;
  onToggleSave: () => void;
  onSetAsStart?: () => void;
  onGetDirections?: () => void;
  onClose?: () => void;
}

export function PlacePreviewCard({
  place,
  isSaved,
  startNodeId,
  onToggleSave,
  onSetAsStart,
  onGetDirections,
}: Props) {
  const navigate = useNavigate();
  const { locale } = useLocale();
  const displayName = getLocalizedPlaceName(place, locale);

  const navUrl = place.routeNodeId
    ? serializeMapDirectionsUrl({ fromNodeId: startNodeId, toNodeId: place.routeNodeId })
    : undefined;

  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-ink-primary truncate">{displayName}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge variant={place.category as 'food' | 'shop' | 'department' | 'lab' | 'hall' | 'facility'}>
              {place.category}
            </Badge>
            <VerificationBadge status={place.verification.status} compact />
          </div>
        </div>
      </div>

      {place.shortDescription && (
        <p className="text-sm text-ink-secondary">{place.shortDescription}</p>
      )}

      {!place.hoursConfirmed && <HonestFallback message="Hours not confirmed" />}

      <div className="flex flex-wrap gap-2">
        {navUrl && (
          <Button size="sm" className="min-h-[44px]" onClick={() => onGetDirections ? onGetDirections() : navigate(navUrl)}>
            <Navigation className="h-4 w-4" /> <MessageText source={"Get Directions"} /></Button>
        )}
        <Button
          variant="outline"
          size="sm"
          className="min-h-[44px]"
          onClick={() => navigate(`/place/${place.id}`)}
        >
          <Eye className="h-4 w-4" /> <MessageText source={"View Details"} /></Button>
        {onSetAsStart && place.routeNodeId && (
          <Button variant="outline" size="sm" className="min-h-[44px]" onClick={onSetAsStart}>
            <MapPin className="h-4 w-4 text-atlas-confirmed" /> <MessageText source={"Set as starting point"} /></Button>
        )}
        <Button variant="outline" size="sm" className="min-h-[44px]" onClick={onToggleSave}>
          {isSaved ? <BookmarkCheck className="h-4 w-4 text-atlas-accent" /> : <Bookmark className="h-4 w-4" />}
          {isSaved ? 'Saved' : 'Save'}
        </Button>
        <ShareButton url={`${window.location.origin}${resolvePublicAssetUrl(`place/${place.id}`)}`} title={displayName} />
      </div>
    </Card>
  );
}
