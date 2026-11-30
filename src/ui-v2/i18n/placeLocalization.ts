import type { CampusPlace, PlaceCaseSlot, PlaceLocale } from '@/types/atlas';

export function getLocalizedPlaceName(place: CampusPlace, locale: PlaceLocale): string {
  const localized = place.localization?.names?.[locale];
  return place.localization?.reviewStatus?.[locale] === 'native_reviewed' && localized?.text
    ? localized.text
    : place.name;
}

export function getLocalizedPlaceAliases(place: CampusPlace, locale: PlaceLocale): string[] {
  if (place.localization?.reviewStatus?.[locale] !== 'native_reviewed') return [];
  return place.localization.aliases?.[locale] ?? [];
}

export function getLocalizedPlaceInflection(place: CampusPlace, locale: PlaceLocale, slot: PlaceCaseSlot): string | undefined {
  if (place.localization?.reviewStatus?.[locale] !== 'native_reviewed') return undefined;
  return place.localization.inflections?.[locale]?.[slot];
}
