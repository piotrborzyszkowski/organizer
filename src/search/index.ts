import type { Item } from '../repositories/items';
import type { Place } from '../repositories/places';
import type { Placement } from '../repositories/placements';
import { RankableItem, RankedItem, rankItems } from './rank';
import { searchItemsFts, searchPlacesFts } from '../db/fts';

export type SearchIndex = RankableItem[];

export function buildIndex(items: Item[], places: Place[], placements: Placement[]): SearchIndex {
  const placeMap = new Map(places.map((p) => [p.id, p]));

  const latestPlacement = new Map<string, Placement>();
  for (const placement of placements) {
    const current = latestPlacement.get(placement.itemId);
    if (!current || placement.savedAt > current.savedAt) {
      latestPlacement.set(placement.itemId, placement);
    }
  }

  return items.map((item) => {
    const latest = latestPlacement.get(item.id);
    const place = latest ? placeMap.get(latest.placeId) : undefined;
    const parentPlace = place?.parentPlaceId ? placeMap.get(place.parentPlaceId) : undefined;
    return {
      id: item.id,
      name: item.name,
      normalizedName: item.normalizedName,
      photoUri: item.photoUri ?? undefined,
      currentPlaceId: place?.id,
      currentPlaceName: place?.name,
      currentPlaceParentName: parentPlace?.name,
      currentPlaceRoom: place?.room,
      currentPlaceNotes: place?.notes,
      currentPlacePhotoUri: place?.photoUri,
      latestPlacementAt: latest?.savedAt,
    };
  });
}

export function search(index: SearchIndex, query: string): RankedItem[] {
  return rankItems(index, query);
}

/** FTS-accelerated item search. Falls back to in-memory rank if FTS unavailable. */
export async function searchItemsAsync(
  query: string,
  index: SearchIndex,
): Promise<RankedItem[]> {
  const ids = await searchItemsFts(query);
  if (ids.length === 0) {
    // FTS unavailable or no results — fall back to in-memory
    return rankItems(index, query);
  }
  const idSet = new Set(ids);
  const filtered = index.filter((item) => idSet.has(item.id));
  // Preserve FTS rank order
  filtered.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  return filtered as RankedItem[];
}

/** FTS-accelerated place search. Returns matched Place IDs in rank order. */
export async function searchPlacesAsync(query: string): Promise<string[]> {
  return searchPlacesFts(query);
}
