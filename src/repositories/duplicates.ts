import { normalizeText } from '../search/normalize';
import type { Item } from './items';
import type { Place } from './places';
import type { Placement } from './placements';

export interface DuplicateItemMatch {
  id: string;
  name: string;
  currentPlaceName?: string;
  currentPlaceParentName?: string;
  photoUri?: string;
}

export interface DuplicatePlaceMatch {
  id: string;
  name: string;
  parentPlaceName?: string;
  photoUri?: string;
}

/**
 * Returns up to 3 existing items whose normalized name matches the given name
 * and are at the same target place (or have no location yet).
 */
export function findLikelyDuplicateItem(
  name: string,
  items: Item[],
  placements: Placement[],
  targetPlaceId?: string,
): DuplicateItemMatch[] {
  if (!name || name.length < 2) return [];
  const normalized = normalizeText(name);

  const latestPlacement = new Map<string, Placement>();
  for (const p of placements) {
    const cur = latestPlacement.get(p.itemId);
    if (!cur || p.savedAt > cur.savedAt) latestPlacement.set(p.itemId, p);
  }

  const matches: DuplicateItemMatch[] = [];
  for (const item of items) {
    if (item.normalizedName !== normalized) continue;
    const latest = latestPlacement.get(item.id);
    const currentPlaceId = latest?.placeId;
    if (targetPlaceId && currentPlaceId && currentPlaceId !== targetPlaceId) continue;
    matches.push({
      id: item.id,
      name: item.name,
      photoUri: item.photoUri,
    });
    if (matches.length >= 3) break;
  }
  return matches;
}

/**
 * Returns up to 3 existing places whose normalized name matches and are under the same parent.
 */
export function findLikelyDuplicatePlace(
  name: string,
  parentId: string | undefined,
  places: Place[],
): DuplicatePlaceMatch[] {
  if (!name || name.length < 2) return [];
  const normalized = normalizeText(name);

  const matches: DuplicatePlaceMatch[] = [];
  for (const place of places) {
    if (normalizeText(place.name) !== normalized) continue;
    if (place.parentPlaceId !== (parentId ?? undefined)) continue;
    matches.push({
      id: place.id,
      name: place.name,
      photoUri: place.photoUri,
    });
    if (matches.length >= 3) break;
  }
  return matches;
}
