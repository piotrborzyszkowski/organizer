import { normalizeText } from './normalize';

export interface RankableItem {
  id: string;
  name: string;
  normalizedName: string;
  photoUri?: string;
  currentPlaceName?: string;
  currentPlaceParentName?: string;
  currentPlaceRoom?: string;
  currentPlaceNotes?: string;
  currentPlaceId?: string;
  currentPlacePhotoUri?: string;
  latestPlacementAt?: number;
}

export interface RankedItem extends RankableItem {
  tier: number;
}

// Optimal string alignment distance (simplified Damerau-Levenshtein)
function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (__, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }

  return dp[m][n];
}

function minWordDistance(query: string, itemName: string): number {
  const words = itemName.split(' ');
  return Math.min(...words.map((w) => editDistance(query, w)));
}

export function rankItems(items: RankableItem[], rawQuery: string): RankedItem[] {
  if (!rawQuery || rawQuery.length < 2) return [];

  const q = normalizeText(rawQuery);
  if (q.length < 2) return [];
  const tolerance = q.length <= 4 ? 1 : 2;

  const results: RankedItem[] = [];

  for (const item of items) {
    const name = item.normalizedName;
    let tier = -1;

    if (name.startsWith(q)) {
      tier = 1;
    } else if (name.split(' ').some((word) => word.startsWith(q))) {
      tier = 2;
    } else if (name.includes(q)) {
      tier = 3;
    } else if (minWordDistance(q, name) <= tolerance) {
      tier = 4;
    } else {
      const placeText = [item.currentPlaceName, item.currentPlaceRoom, item.currentPlaceNotes]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

      if (placeText.includes(q)) {
        tier = 5;
      }
    }

    if (tier !== -1) {
      results.push({ ...item, tier });
    }
  }

  results.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    return (b.latestPlacementAt ?? 0) - (a.latestPlacementAt ?? 0);
  });

  return results;
}
