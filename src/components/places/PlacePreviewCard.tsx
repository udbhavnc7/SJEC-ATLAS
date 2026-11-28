import { useNavigate } from 'react-router-dom';
import { Navigation, Eye, Bookmark, BookmarkCheck } from 'lucide-react';
import type { CampusPlace } from '@/types/atlas';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { VerificationBadge } from '@/components/common/VerificationBadge';
import { ShareButton } from '@/components/common/ShareButton';
import { HonestFallback } from '@/components/common/HonestFallback';

interface Props {
  place: CampusPlace;
  isSaved: boolean;
  onToggleSave: () => void;
  onClose?: () => void;
}

export function PlacePreviewCard({ place, isSaved, onToggleSave }: Props) {
  const navigate = useNavigate();

  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-ink-primary truncate">{place.name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge variant={place.category as 'food' | 'shop' | 'department' | 'lab' | 'hall' | 'facility'}>{place.category}</Badge>
            <VerificationBadge status={place.verification.status} compact />
          </div>
        </div>
      </div>

      {place.shortDescription && (
        <p className="text-sm text-ink-secondary">{place.shortDescription}</p>
      )}

      {!place.hoursConfirmed && (
        <HonestFallback message="Hours not confirmed" />
      )}

      <div className="flex flex-wrap gap-2">
        {place.routeNodeId && (
          <Button size="sm" className="min-h-[44px]" onClick={() => navigate(`/navigate?to=${place.routeNodeId}`)}>
            <Navigation className="h-4 w-4" /> Get Directions
          </Button>
        )}
        <Button variant="outline" size="sm" className="min-h-[44px]" onClick={() => navigate(`/place/${place.id}`)}>
          <Eye className="h-4 w-4" /> View Details
        </Button>
        <Button variant="outline" size="sm" className="min-h-[44px]" onClick={onToggleSave}>
          {isSaved ? <BookmarkCheck className="h-4 w-4 text-atlas-accent" /> : <Bookmark className="h-4 w-4" />}
          {isSaved ? 'Saved' : 'Save'}
        </Button>
        <ShareButton url={`${window.location.origin}/place/${place.id}`} title={place.name} />
      </div>
    </Card>
  );
}
