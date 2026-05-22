import { getDb } from '../db/client';
import { normalizeText } from '../search/normalize';

export interface Category {
  id: string;
  name: string;
  normalizedName: string;
  lastUsedAt: number;
  createdAt: number;
}

function rowToCategory(row: Record<string, unknown>): Category {
  return {
    id: row.id as string,
    name: row.name as string,
    normalizedName: row.normalized_name as string,
    lastUsedAt: row.last_used_at as number,
    createdAt: row.created_at as number,
  };
}

function generateId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** Race-safe: INSERT OR IGNORE on normalized_name, then SELECT back. */
export async function createOrGetCategory(name: string): Promise<Category> {
  const db = await getDb();
  const normalized = normalizeText(name);
  const id = generateId();
  const now = Date.now();
  await db.runAsync(
    'INSERT OR IGNORE INTO categories (id, name, normalized_name, last_used_at, created_at) VALUES (?, ?, ?, ?, ?)',
    [id, name.trim(), normalized, now, now],
  );
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM categories WHERE normalized_name = ?',
    [normalized],
  );
  return rowToCategory(row!);
}

export async function touchCategory(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE categories SET last_used_at = ? WHERE id = ?', [Date.now(), id]);
}

export async function listAllCategories(): Promise<Category[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM categories ORDER BY last_used_at DESC, name ASC',
  );
  return rows.map(rowToCategory);
}

export function rankCategoriesInMemory(
  categories: Category[],
  query: string,
  limit = 10,
): Category[] {
  const q = normalizeText(query);
  if (!q) return [];

  type Ranked = { cat: Category; tier: number };
  const results: Ranked[] = [];

  for (const cat of categories) {
    const n = cat.normalizedName;
    if (n === q) {
      results.push({ cat, tier: 1 });
    } else if (n.startsWith(q)) {
      results.push({ cat, tier: 2 });
    } else if (n.includes(q)) {
      results.push({ cat, tier: 3 });
    }
  }

  results.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    return a.cat.name.localeCompare(b.cat.name);
  });

  return results.slice(0, limit).map((r) => r.cat);
}

export function hasExactCategoryMatch(categories: Category[], query: string): boolean {
  const q = normalizeText(query);
  return categories.some((c) => c.normalizedName === q);
}
