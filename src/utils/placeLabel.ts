import type { Place } from '../repositories/places';

/** Formats a place name as "Parent → Child" when the place has a parent. */
export function formatPlaceLabel(
  place: { id: string; name: string; parentPlaceId?: string } | undefined,
  placesById: Map<string, Place>,
): string {
  if (!place) return '';
  if (!place.parentPlaceId) return place.name;
  const parent = placesById.get(place.parentPlaceId);
  if (!parent) return place.name;
  return `${parent.name} → ${place.name}`;
}

/** Formats a place name from Quick Save context (place + optional parent name known inline). */
export function formatPlaceLabelFromParts(
  placeName: string,
  parentName?: string,
): string {
  if (!parentName) return placeName;
  return `${parentName} → ${placeName}`;
}

/**
 * Formats the full ancestor chain "Root → Mid → Leaf".
 * If the joined string exceeds maxChars, the leftmost ancestors are replaced with "…".
 * Always preserves the leaf (place) name.
 */
export function formatFullPlacePath(
  place: { id: string; name: string; parentPlaceId?: string } | undefined,
  placesById: Map<string, { id: string; name: string; parentPlaceId?: string }>,
  options?: { maxChars?: number },
): string {
  if (!place) return '';
  const chain: string[] = [place.name];
  let current = place;
  const seen = new Set<string>([place.id]);
  while (current.parentPlaceId) {
    const parent = placesById.get(current.parentPlaceId);
    if (!parent || seen.has(parent.id)) break;
    seen.add(parent.id);
    chain.unshift(parent.name);
    current = parent;
  }
  const sep = ' → ';
  const max = options?.maxChars;
  if (!max || chain.length <= 1) return chain.join(sep);

  let joined = chain.join(sep);
  if (joined.length <= max) return joined;

  const leaf = chain[chain.length - 1];
  for (let drop = 1; drop < chain.length; drop++) {
    const remaining = chain.slice(drop);
    joined = '…' + sep + remaining.join(sep);
    if (joined.length <= max) return joined;
    if (remaining.length === 1) return '…' + sep + leaf;
  }
  return leaf;
}

/**
 * Formats a place's deep name leaf-first with "Inside" as separator:
 * "Drawer Inside Kitchen Inside Home". Returns just the place name when no parents.
 * Falls back to the plain place name if any ancestor lookup fails.
 */
export function formatDeepPlaceName(
  place: { id: string; name: string; parentPlaceId?: string } | undefined,
  placesById: Map<string, { id: string; name: string; parentPlaceId?: string }>,
): string {
  if (!place) return '';
  try {
    const chain: string[] = [place.name];
    let current = place;
    const seen = new Set<string>([place.id]);
    while (current.parentPlaceId) {
      const parent = placesById.get(current.parentPlaceId);
      if (!parent || seen.has(parent.id)) break;
      seen.add(parent.id);
      chain.push(parent.name);
      current = parent;
    }
    return chain.join(' Inside ');
  } catch {
    return place.name;
  }
}
