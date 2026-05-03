import { getDb } from '../db/client';
import { normalizeText } from '../search/normalize';

export interface Item {
  id: string;
  name: string;
  normalizedName: string;
  createdAt: number;
}

function generateId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function rowToItem(row: Record<string, unknown>): Item {
  return {
    id: row.id as string,
    name: row.name as string,
    normalizedName: row.normalized_name as string,
    createdAt: row.created_at as number,
  };
}

export async function findOrCreateItem(name: string): Promise<Item> {
  const db = await getDb();
  const normalized = normalizeText(name);

  const existing = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM items WHERE normalized_name = ?',
    [normalized],
  );
  if (existing) return rowToItem(existing);

  const id = generateId();
  const now = Date.now();
  await db.runAsync(
    'INSERT INTO items (id, name, normalized_name, created_at) VALUES (?, ?, ?, ?)',
    [id, name.trim(), normalized, now],
  );
  return { id, name: name.trim(), normalizedName: normalized, createdAt: now };
}

export async function listItems(): Promise<Item[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM items ORDER BY created_at DESC',
  );
  return rows.map(rowToItem);
}

export async function updateItemName(id: string, newName: string): Promise<void> {
  const db = await getDb();
  const normalized = normalizeText(newName.trim());
  await db.runAsync('UPDATE items SET name = ?, normalized_name = ? WHERE id = ?', [
    newName.trim(),
    normalized,
    id,
  ]);
}

export async function getItemById(id: string): Promise<Item | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM items WHERE id = ?',
    [id],
  );
  return row ? rowToItem(row) : null;
}
