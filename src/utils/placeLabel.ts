import type { Place } from '../repositories/places';

type PlaceLike = { id: string; name: string; parentPlaceId?: string };
type PlaceMap = Map<string, PlaceLike>;

/**
 * Compact one-line label — just the place name. Per design contract, ancestor
 * chains belong on a separate secondary line; inline usages (e.g. "from X")
 * should show only the leaf name.
 */
export function formatPlaceLabel(
  place: PlaceLike | undefined,
  _placesById: Map<string, Place>,
): string {
  return place?.name ?? '';
}

/** Same as above but for Quick Save call sites that don't have placesById. */
export function formatPlaceLabelFromParts(
  placeName: string,
  _parentName?: string,
): string {
  return placeName;
}

/**
 * Two-level hierarchy formatter: primary = place name, secondary = ancestor
 * chain rendered as "Inside Parent · Inside Grandparent · …" from nearest to
 * farthest ancestor. Returns `secondary: null` when the place has no parent.
 */
export function formatPlaceHierarchy(
  place: PlaceLike | undefined,
  placesById: Map<string, PlaceLike>,
): { primary: string; secondary: string | null } {
  if (!place) return { primary: '', secondary: null };
  const ancestors: string[] = [];
  const seen = new Set<string>([place.id]);
  let current: PlaceLike | undefined = place;
  while (current?.parentPlaceId) {
    const parent = placesById.get(current.parentPlaceId);
    if (!parent || seen.has(parent.id)) break;
    seen.add(parent.id);
    ancestors.push(parent.name);
    current = parent;
  }
  const secondary = ancestors.length
    ? ancestors.map((n) => `Inside ${n}`).join(' · ')
    : null;
  return { primary: place.name, secondary };
}

/**
 * Legacy full-path formatter kept only for callers that haven't migrated to
 * the two-line PlaceHierarchyLabel yet. Returns a single-line " · "-joined
 * ancestor chain.
 */
export function formatFullPlacePath(
  place: PlaceLike | undefined,
  placesById: Map<string, PlaceLike>,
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
  const sep = ' · ';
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
