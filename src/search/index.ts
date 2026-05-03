import type { Item } from '../repositories/items';
import type { Place } from '../repositories/places';
import type { Placement } from '../repositories/placements';
import { RankableItem, RankedItem, rankItems } from './rank';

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
    return {
      id: item.id,
      name: item.name,
      normalizedName: item.normalizedName,
      currentPlaceId: place?.id,
      currentPlaceName: place?.name,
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
