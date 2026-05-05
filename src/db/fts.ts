import { getDb } from './client';
import { normalizeText } from '../search/normalize';

let _ftsAvailable: boolean | null = null;

export async function checkFtsAvailability(): Promise<boolean> {
  if (_ftsAvailable !== null) return _ftsAvailable;
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<{ 'sqlite_compileoption_used(\'ENABLE_FTS5\')': number }>(
      "SELECT sqlite_compileoption_used('ENABLE_FTS5')",
    );
    _ftsAvailable = row ? (Object.values(row)[0] as number) === 1 : false;
  } catch {
    _ftsAvailable = false;
  }
  return _ftsAvailable;
}

export async function initFts(): Promise<void> {
  const available = await checkFtsAvailability();
  if (!available) return;

  const db = await getDb();

  await db.execAsync(`
    CREATE VIRTUAL TABLE IF NOT EXISTS items_fts USING fts5(
      id UNINDEXED,
      name,
      normalized_name,
      notes,
      tokenize='unicode61 remove_diacritics 2'
    )
  `);

  await db.execAsync(`
    CREATE VIRTUAL TABLE IF NOT EXISTS places_fts USING fts5(
      id UNINDEXED,
      name,
      normalized_name,
      room,
      notes,
      tokenize='unicode61 remove_diacritics 2'
    )
  `);

  // Backfill if empty
  const itemCount = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) as c FROM items_fts');
  if (itemCount && itemCount.c === 0) {
    await db.execAsync(`
      INSERT INTO items_fts (id, name, normalized_name, notes)
      SELECT id, name, normalized_name, COALESCE(notes, '') FROM items
    `);
  }

  const placeCount = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) as c FROM places_fts');
  if (placeCount && placeCount.c === 0) {
    await db.execAsync(`
      INSERT INTO places_fts (id, name, normalized_name, room, notes)
      SELECT id, name, LOWER(name), COALESCE(room, ''), COALESCE(notes, '') FROM places
    `);
  }
}

function buildFtsQuery(raw: string): string {
  const sanitized = raw.replace(/["*^:()\-]/g, ' ');
  const tokens = sanitized.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return '""';
  return tokens.map((t) => `"${t}"*`).join(' ');
}

export async function searchItemsFts(query: string): Promise<string[]> {
  if (!_ftsAvailable) return [];
  const db = await getDb();
  const ftsQuery = buildFtsQuery(normalizeText(query));
  try {
    const rows = await db.getAllAsync<{ id: string }>(
      `SELECT id FROM items_fts WHERE items_fts MATCH ? ORDER BY bm25(items_fts, 0, 5.0, 1.0, 1.0)`,
      [ftsQuery],
    );
    return rows.map((r) => r.id);
  } catch {
    return [];
  }
}

export async function searchPlacesFts(query: string): Promise<string[]> {
  if (!_ftsAvailable) return [];
  const db = await getDb();
  const ftsQuery = buildFtsQuery(normalizeText(query));
  try {
    const rows = await db.getAllAsync<{ id: string }>(
      `SELECT id FROM places_fts WHERE places_fts MATCH ? ORDER BY bm25(places_fts, 0, 5.0, 1.0, 1.0, 1.0)`,
      [ftsQuery],
    );
    return rows.map((r) => r.id);
  } catch {
    return [];
  }
}

export async function syncItemToFts(item: {
  id: string;
  name: string;
  normalizedName: string;
  notes?: string;
}): Promise<void> {
  if (!_ftsAvailable) return;
  const db = await getDb();
  await db.runAsync('DELETE FROM items_fts WHERE id = ?', [item.id]);
  await db.runAsync(
    'INSERT INTO items_fts (id, name, normalized_name, notes) VALUES (?, ?, ?, ?)',
    [item.id, item.name, item.normalizedName, item.notes ?? ''],
  );
}

export async function syncPlaceToFts(place: {
  id: string;
  name: string;
  room?: string;
  notes?: string;
}): Promise<void> {
  if (!_ftsAvailable) return;
  const db = await getDb();
  await db.runAsync('DELETE FROM places_fts WHERE id = ?', [place.id]);
  await db.runAsync(
    'INSERT INTO places_fts (id, name, normalized_name, room, notes) VALUES (?, ?, ?, ?, ?)',
    [place.id, place.name, normalizeText(place.name), place.room ?? '', place.notes ?? ''],
  );
}

export async function deleteItemFromFts(id: string): Promise<void> {
  if (!_ftsAvailable) return;
  const db = await getDb();
  await db.runAsync('DELETE FROM items_fts WHERE id = ?', [id]);
}

export async function deletePlaceFromFts(id: string): Promise<void> {
  if (!_ftsAvailable) return;
  const db = await getDb();
  await db.runAsync('DELETE FROM places_fts WHERE id = ?', [id]);
}
