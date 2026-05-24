import { formatPlaceHierarchy } from './placeLabel';

type P = { id: string; name: string; parentPlaceId?: string };

function makeMap(places: P[]): Map<string, P> {
  return new Map(places.map((p) => [p.id, p]));
}

describe('formatPlaceHierarchy', () => {
  it('returns primary only when place has no parent', () => {
    const place: P = { id: '1', name: 'Kitchen' };
    const map = makeMap([place]);
    expect(formatPlaceHierarchy(place, map)).toEqual({
      primary: 'Kitchen',
      secondary: null,
    });
  });

  it('formats secondary as "Inside X" with one ancestor', () => {
    const parent: P = { id: 'p', name: 'Kitchen' };
    const child: P = { id: 'c', name: 'Drawer', parentPlaceId: 'p' };
    const map = makeMap([parent, child]);
    expect(formatPlaceHierarchy(child, map)).toEqual({
      primary: 'Drawer',
      secondary: 'Inside Kitchen',
    });
  });

  it('joins multiple ancestors with " · " from nearest to farthest', () => {
    const a: P = { id: 'a', name: 'House' };
    const b: P = { id: 'b', name: 'Kitchen', parentPlaceId: 'a' };
    const c: P = { id: 'c', name: 'Drawer', parentPlaceId: 'b' };
    const d: P = { id: 'd', name: 'Spice Box', parentPlaceId: 'c' };
    const map = makeMap([a, b, c, d]);
    expect(formatPlaceHierarchy(d, map)).toEqual({
      primary: 'Spice Box',
      secondary: 'Inside Drawer · Inside Kitchen · Inside House',
    });
  });

  it('returns empty parts for undefined place', () => {
    expect(formatPlaceHierarchy(undefined, makeMap([]))).toEqual({
      primary: '',
      secondary: null,
    });
  });

  it('stops walking when a parent reference is missing from the map', () => {
    const child: P = { id: 'c', name: 'Drawer', parentPlaceId: 'missing' };
    const map = makeMap([child]);
    expect(formatPlaceHierarchy(child, map)).toEqual({
      primary: 'Drawer',
      secondary: null,
    });
  });

  it('terminates on cycles without infinite-looping', () => {
    const a: P = { id: 'a', name: 'A', parentPlaceId: 'b' };
    const b: P = { id: 'b', name: 'B', parentPlaceId: 'a' };
    const map = makeMap([a, b]);
    const result = formatPlaceHierarchy(a, map);
    expect(result.primary).toBe('A');
    expect(result.secondary).toBe('Inside B');
  });
});
