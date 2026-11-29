import { describe, expect, it } from 'vitest';
import type { GuidedTour } from '../../../types/atlas';
import { guidedTours } from '../../../data/tours';
import { places } from '../../../data/places';
import {
  getNextTourStop,
  getPreviousTourStop,
  getTourPlaceIds,
  getTourProgress,
  getTourStopAt,
  getTourStopViews,
  sortTourStops,
  validateTour,
} from '../tourProgress';

const meta = {
  status: 'verified' as const,
  origin: 'campus_survey' as const,
  source: 'unit-test',
  updatedAt: '2026-11-29T00:00:00.000Z',
};

function makeTour(overrides: Partial<GuidedTour> = {}): GuidedTour {
  return {
    id: 'tour-test',
    title: 'Test Tour',
    subtitle: 'Test subtitle',
    stops: [
      { order: 2, placeId: 'plc-canteen', highlightNote: 'Second stop' },
      { order: 1, placeId: 'plc-lassi-cafe', highlightNote: 'First stop' },
      { order: 3, placeId: 'plc-central-library', highlightNote: 'Third stop' },
    ],
    verification: meta,
    ...overrides,
  };
}

describe('Phase 6A — guided tour progress', () => {
  it('sorts stops by curated order, not array position', () => {
    const sorted = sortTourStops(makeTour());
    expect(sorted.map((stop) => stop.placeId)).toEqual([
      'plc-lassi-cafe',
      'plc-canteen',
      'plc-central-library',
    ]);
  });

  it('exposes 1-based stop positions and boundary flags', () => {
    const views = getTourStopViews(makeTour());

    expect(views.map((view) => view.position)).toEqual([1, 2, 3]);
    expect(views.every((view) => view.total === 3)).toBe(true);
    expect(views[0].isFirst).toBe(true);
    expect(views[0].isLast).toBe(false);
    expect(views[2].isLast).toBe(true);
  });

  it('walks forward and backward without going out of bounds', () => {
    const tour = makeTour();

    expect(getTourStopAt(tour, -1)).toBeNull();
    expect(getTourStopAt(tour, 99)).toBeNull();
    expect(getNextTourStop(tour, 0)?.stop.placeId).toBe('plc-canteen');
    expect(getNextTourStop(tour, 2)).toBeNull();
    expect(getPreviousTourStop(tour, 1)?.stop.placeId).toBe('plc-lassi-cafe');
    expect(getPreviousTourStop(tour, 0)).toBeNull();
  });

  it('computes honest progress percentages', () => {
    const tour = makeTour();

    expect(getTourProgress(tour, 0)).toEqual({
      completedStops: 1,
      totalStops: 3,
      percent: 33,
      isComplete: false,
    });
    expect(getTourProgress(tour, 2)).toEqual({
      completedStops: 3,
      totalStops: 3,
      percent: 100,
      isComplete: true,
    });
  });

  it('handles an empty tour without dividing by zero', () => {
    const tour = makeTour({ stops: [] });

    expect(getTourProgress(tour, 0)).toEqual({
      completedStops: 0,
      totalStops: 0,
      percent: 0,
      isComplete: false,
    });
    expect(getTourStopAt(tour, 0)).toBeNull();
  });

  it('reports malformed tours', () => {
    const errors = validateTour(
      makeTour({
        stops: [
          { order: 1, placeId: 'missing-place', highlightNote: '' },
          { order: 1, placeId: 'plc-lassi-cafe', highlightNote: 'Duplicate order' },
        ],
      }),
      new Set(['plc-lassi-cafe'])
    );

    expect(errors.some((error) => /unknown place/.test(error))).toBe(true);
    expect(errors.some((error) => /Duplicate stop order/.test(error))).toBe(true);
    expect(errors.some((error) => /highlight note/.test(error))).toBe(true);
  });

  it('ships only valid curated tours', () => {
    const knownPlaceIds = new Set(places.map((place) => place.id));

    for (const tour of guidedTours) {
      expect(validateTour(tour, knownPlaceIds), tour.id).toEqual([]);
      expect(tour.stops.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps tour place ids unique per tour', () => {
    for (const tour of guidedTours) {
      const ids = getTourPlaceIds(tour);
      expect(new Set(ids).size, tour.id).toBe(ids.length);
    }
  });
});
