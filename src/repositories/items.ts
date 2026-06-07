import { getDb } from '../db/client';
import { normalizeText } from '../search/normalize';
import { syncItemToFts, deleteItemFromFts } from '../db/fts';

export interface Item {
  id: string;
  name: string;
  normalizedName: string;
  photoUri?: string;
  categoryId?: string;
  category?: string;
  notes?: string;
  /** Backend metadata (e.g. recognition tags). Not surfaced in the UI. */
  tags?: string[];
  createdAt: number;
}

function generateId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** Parse the JSON-encoded `tags` column into a string array, tolerating junk. */
function parseTags(raw: unknown): string[] | undefined {
  if (typeof raw !== 'string' || raw.length === 0) return undefined;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const tags = parsed.filter((t): t is string => typeof t === 'string');
      return tags.length > 0 ? tags : undefined;
    }
  } catch {
    // Malformed metadata — ignore rather than fail the read.
  }
  return undefined;
}

/** Serialize tags for storage, or null when there are none. */
function serializeTags(tags?: string[]): string | null {
  const cleaned = tags?.filter((t) => typeof t === 'string' && t.trim().length > 0);
  return cleaned && cleaned.length > 0 ? JSON.stringify(cleaned) : null;
}

function rowToItem(row: Record<string, unknown>): Item {
  return {
    id: row.id as string,
    name: row.name as string,
    normalizedName: row.normalized_name as string,
    photoUri: (row.photo_uri as string | null) ?? undefined,
    categoryId: (row.category_id as string | null) ?? undefined,
    category: (row.category_name as string | null) ?? undefined,
    notes: (row.notes as string | null) ?? undefined,
    tags: parseTags(row.tags),
    createdAt: row.created_at as number,
  };
}

export async function findOrCreateItem(name: string): Promise<Item> {
  const db = await getDb();
  const normalized = normalizeText(name);

  const existing = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT i.*, c.name as category_name FROM items i LEFT JOIN categories c ON c.id = i.category_id WHERE i.normalized_name = ?',
    [normalized],
  );
  if (existing) return rowToItem(existing);

  const id = generateId();
  const now = Date.now();
  await db.runAsync(
    'INSERT INTO items (id, name, normalized_name, created_at) VALUES (?, ?, ?, ?)',
    [id, name.trim(), normalized, now],
  );
  const item: Item = { id, name: name.trim(), normalizedName: normalized, createdAt: now };
  await syncItemToFts(item);
  return item;
}

export async function createItem(data: {
  name: string;
  photoUri?: string;
  categoryId?: string;
  categoryName?: string;
  notes?: string;
  /** Backend metadata (e.g. recognition tags). Not surfaced in the UI. */
  tags?: string[];
}): Promise<Item> {
  const db = await getDb();
  const normalized = normalizeText(data.name);

  const existing = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT i.*, c.name as category_name FROM items i LEFT JOIN categories c ON c.id = i.category_id WHERE i.normalized_name = ?',
    [normalized],
  );
  if (existing) return rowToItem(existing);

  const id = generateId();
  const now = Date.now();
  const tagsJson = serializeTags(data.tags);
  await db.runAsync(
    'INSERT INTO items (id, name, normalized_name, photo_uri, category_id, notes, tags, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [
      id,
      data.name.trim(),
      normalized,
      data.photoUri ?? null,
      data.categoryId ?? null,
      data.notes?.trim() ?? null,
      tagsJson,
      now,
    ],
  );
  const item: Item = {
    id,
    name: data.name.trim(),
    normalizedName: normalized,
    photoUri: data.photoUri,
    categoryId: data.categoryId,
    category: data.categoryName,
    notes: data.notes?.trim(),
    tags: parseTags(tagsJson),
    createdAt: now,
  };
  await syncItemToFts(item);
  return item;
}

export async function listItems(): Promise<Item[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT i.*, c.name as category_name FROM items i LEFT JOIN categories c ON c.id = i.category_id ORDER BY i.created_at DESC',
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

export async function updateItem(
  id: string,
  data: { name: string; photoUri?: string | null; categoryId?: string; notes?: string },
): Promise<void> {
  const db = await getDb();
  const normalized = normalizeText(data.name.trim());
  await db.runAsync(
    'UPDATE items SET name = ?, normalized_name = ?, photo_uri = ?, category_id = ?, notes = ? WHERE id = ?',
    [
      data.name.trim(),
      normalized,
      data.photoUri ?? null,
      data.categoryId ?? null,
      data.notes?.trim() ?? null,
      id,
    ],
  );
  await syncItemToFts({ id, name: data.name.trim(), normalizedName: normalized, notes: data.notes?.trim() });
}

/**
 * Hard-deletes an item: clears placements + movements + FTS. Returns the photo URI
 * (if any) so the caller can clean up the file.
 */
export async function deleteItem(id: string): Promise<{ photoUri: string | null }> {
  const db = await getDb();
  let photoUri: string | null = null;
  await db.withTransactionAsync(async () => {
    const row = await db.getFirstAsync<{ photo_uri: string | null }>(
      'SELECT photo_uri FROM items WHERE id = ?',
      [id],
    );
    photoUri = row?.photo_uri ?? null;
    await db.runAsync('DELETE FROM item_movements WHERE item_id = ?', [id]);
    await db.runAsync('DELETE FROM placements WHERE item_id = ?', [id]);
    await db.runAsync('DELETE FROM items WHERE id = ?', [id]);
  });
  await deleteItemFromFts(id);
  return { photoUri };
}

export async function getItemById(id: string): Promise<Item | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT i.*, c.name as category_name FROM items i LEFT JOIN categories c ON c.id = i.category_id WHERE i.id = ?',
    [id],
  );
  return row ? rowToItem(row) : null;
}
