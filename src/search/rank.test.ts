import { rankItems, RankableItem } from './rank';

function item(name: string, normalizedName: string, placeName?: string): RankableItem {
  return {
    id: name,
    name,
    normalizedName,
    currentPlaceName: placeName,
    latestPlacementAt: Date.now(),
  };
}

describe('rankItems', () => {
  it('returns empty array for query under 2 characters', () => {
    expect(rankItems([item('abc', 'abc')], 'a')).toHaveLength(0);
    expect(rankItems([item('abc', 'abc')], '')).toHaveLength(0);
  });

  it('tier 1 — exact prefix match', () => {
    const results = rankItems([item('kosz', 'kosz'), item('Koszyk', 'koszyk'), item('other', 'other')], 'kos');
    expect(results.filter((r) => r.tier === 1)).toHaveLength(2);
    expect(results.find((r) => r.id === 'other')).toBeUndefined();
  });

  it('tier 1 — kos finds both kosz and Koszyk', () => {
    const results = rankItems([item('kosz', 'kosz'), item('Koszyk', 'koszyk')], 'kos');
    expect(results).toHaveLength(2);
    results.forEach((r) => expect(r.tier).toBe(1));
  });

  it('tier 2 — word-start match on multi-word name', () => {
    const results = rankItems([item('My Koszyk', 'my koszyk')], 'kos');
    expect(results[0]?.tier).toBe(2);
  });

  it('tier 3 — substring match', () => {
    const results = rankItems([item('akosz', 'akosz')], 'kos');
    expect(results[0]?.tier).toBe(3);
  });

  it('tier 4 — fuzzy: kasz finds kosz (substitution distance 1)', () => {
    const results = rankItems([item('kosz', 'kosz')], 'kasz');
    expect(results).toHaveLength(1);
    expect(results[0]?.tier).toBe(4);
  });

  it('tier 5 — place name fallback', () => {
    const results = rankItems([item('Scissors', 'scissors', 'Kitchen drawer')], 'kitchen');
    expect(results[0]?.tier).toBe(5);
  });

  it('diacritics: kosc finds item with normalizedName kosc (from kość)', () => {
    const results = rankItems([item('kość', 'kosc')], 'kosc');
    expect(results).toHaveLength(1);
    expect(results[0]?.tier).toBe(1);
  });

  it('sorts by tier first, then recency within tier', () => {
    const older = { ...item('kosz', 'kosz'), latestPlacementAt: 1000 };
    const newer = { ...item('koszyk', 'koszyk'), latestPlacementAt: 2000 };
    const results = rankItems([older, newer], 'kos');
    expect(results[0]?.id).toBe('koszyk');
  });

  it('no results when nothing matches', () => {
    expect(rankItems([item('scissors', 'scissors')], 'xyz')).toHaveLength(0);
  });

  it('does not apply fuzzy on query shorter than 2 chars', () => {
    expect(rankItems([item('ab', 'ab')], 'a')).toHaveLength(0);
  });

  it('tolerance 2 for queries longer than 4 chars', () => {
    // "scisors" vs "scissors" — distance 1 (missing 'c') — within tolerance 2
    const results = rankItems([item('scissors', 'scissors')], 'scisors');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.tier).toBe(4);
  });
});
