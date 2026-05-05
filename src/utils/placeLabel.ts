import type { Place } from '../repositories/places';

/** Formats a place name as "Parent → Child" when the place has a parent. */
export function formatPlaceLabel(
  place: { id: string; name: string; parentPlaceId?: string } | undefined,
  placesById: Map<string, Place>,
): string {
  if (!place) return '';
  if (!place.parentPlaceId) return place.name;
  const parent = placesById.get(place.parentPlaceId);
  if (!parent) return place.name;
  return `${parent.name} → ${place.name}`;
}

/** Formats a place name from Quick Save context (place + optional parent name known inline). */
export function formatPlaceLabelFromParts(
  placeName: string,
  parentName?: string,
): string {
  if (!parentName) return placeName;
  return `${parentName} → ${placeName}`;
}
