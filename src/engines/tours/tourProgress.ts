import type { GuidedTour } from '../../types/atlas';

export interface TourStopView {
  stop: GuidedTour['stops'][number];
  /** 1-based position in the curated sequence. */
  position: number;
  total: number;
  isFirst: boolean;
  isLast: boolean;
}

export interface TourProgress {
  completedStops: number;
  totalStops: number;
  percent: number;
  isComplete: boolean;
}

/**
 * Curated tours are ordered by `stop.order`, never by array position, so an
 * editor can reorder stops without breaking progress.
 */
export function sortTourStops(tour: GuidedTour): GuidedTour['stops'] {
  return [...tour.stops].sort((a, b) => a.order - b.order);
}

export function getTourStopViews(tour: GuidedTour): TourStopView[] {
  const stops = sortTourStops(tour);
  return stops.map((stop, index) => ({
    stop,
    position: index + 1,
    total: stops.length,
    isFirst: index === 0,
    isLast: index === stops.length - 1,
  }));
}

export function getTourStopAt(tour: GuidedTour, zeroBasedIndex: number): TourStopView | null {
  const views = getTourStopViews(tour);
  if (zeroBasedIndex < 0 || zeroBasedIndex >= views.length) return null;
  return views[zeroBasedIndex];
}

export function getNextTourStop(tour: GuidedTour, currentIndex: number): TourStopView | null {
  return getTourStopAt(tour, currentIndex + 1);
}

export function getPreviousTourStop(tour: GuidedTour, currentIndex: number): TourStopView | null {
  return getTourStopAt(tour, currentIndex - 1);
}

export function getTourProgress(tour: GuidedTour, currentIndex: number): TourProgress {
  const totalStops = tour.stops.length;
  if (totalStops === 0) {
    return { completedStops: 0, totalStops: 0, percent: 0, isComplete: false };
  }

  const completedStops = Math.min(totalStops, Math.max(0, currentIndex + 1));
  return {
    completedStops,
    totalStops,
    percent: Math.round((completedStops / totalStops) * 100),
    isComplete: completedStops >= totalStops,
  };
}

export function getTourPlaceIds(tour: GuidedTour): string[] {
  return sortTourStops(tour).map((stop) => stop.placeId);
}

/**
 * Returns human-readable data problems so a malformed tour never ships.
 * `knownPlaceIds` comes from the canonical place repository.
 */
export function validateTour(tour: GuidedTour, knownPlaceIds: ReadonlySet<string>): string[] {
  const errors: string[] = [];

  if (!tour.id.trim()) errors.push('Tour id is required.');
  if (!tour.title.trim()) errors.push('Tour title is required.');
  if (tour.stops.length === 0) errors.push('Tour must contain at least one stop.');

  const seenOrders = new Set<number>();
  for (const stop of tour.stops) {
    if (!Number.isInteger(stop.order) || stop.order < 1) {
      errors.push(`Stop "${stop.placeId}" has an invalid order.`);
    }
    if (seenOrders.has(stop.order)) {
      errors.push(`Duplicate stop order ${stop.order}.`);
    }
    seenOrders.add(stop.order);

    if (!knownPlaceIds.has(stop.placeId)) {
      errors.push(`Stop references unknown place "${stop.placeId}".`);
    }
    if (!stop.highlightNote.trim()) {
      errors.push(`Stop "${stop.placeId}" is missing a highlight note.`);
    }
  }

  return errors;
}
