import { normalizeText } from '../search/normalize';
import type { Place } from '../repositories/places';

export const PLACE_SEARCH_RESULT_CAP = 50;

export interface FilteredPlaceResult {
  rows: Place[];
  truncated: boolean;
}

function ancestorNames(place: Place, placesById: Map<string, Place>): string[] {
  const names: string[] = [];
  const seen = new Set<string>([place.id]);
  let current: Place | undefined = place;
  while (current?.parentPlaceId) {
    const parent = placesById.get(current.parentPlaceId);
    if (!parent || seen.has(parent.id)) break;
    seen.add(parent.id);
    names.push(parent.name);
    current = parent;
  }
  return names;
}

/**
 * Filters places by AND-matching every query token against the place's normalized name
 * or any normalized ancestor name. Excluded ids are removed first. Caps results at 50.
 */
export function filterPlaces(
  places: Place[],
  query: string,
  options?: { exclude?: ReadonlySet<string>; placesById?: Map<string, Place> },
): FilteredPlaceResult {
  const exclude = options?.exclude;
  const placesById = options?.placesById ?? new Map(places.map((p) => [p.id, p]));

  const normalized = normalizeText(query);
  const tokens = normalized.length === 0 ? [] : normalized.split(' ').filter(Boolean);

  const matches: Place[] = [];
  for (const place of places) {
    if (exclude?.has(place.id)) continue;
    if (tokens.length === 0) {
      matches.push(place);
      continue;
    }
    const haystacks = [normalizeText(place.name), ...ancestorNames(place, placesById).map(normalizeText)];
    const allMatch = tokens.every((tok) => haystacks.some((h) => h.includes(tok)));
    if (allMatch) matches.push(place);
  }

  return {
    rows: matches.slice(0, PLACE_SEARCH_RESULT_CAP),
    truncated: matches.length > PLACE_SEARCH_RESULT_CAP,
  };
}

/** Returns id of placeId plus all of its descendants (transitive children). */
export function collectDescendantIds(rootId: string, places: Place[]): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const p of places) {
    if (p.parentPlaceId) {
      const list = childrenByParent.get(p.parentPlaceId);
      if (list) list.push(p.id);
      else childrenByParent.set(p.parentPlaceId, [p.id]);
    }
  }
  const result = new Set<string>([rootId]);
  const stack = [rootId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    const kids = childrenByParent.get(id);
    if (!kids) continue;
    for (const k of kids) {
      if (!result.has(k)) {
        result.add(k);
        stack.push(k);
      }
    }
  }
  return result;
}
