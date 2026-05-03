import { getDb } from '../db/client';

export interface Placement {
  id: string;
  itemId: string;
  placeId: string;
  savedAt: number;
}

function generateId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function rowToPlacement(row: Record<string, unknown>): Placement {
  return {
    id: row.id as string,
    itemId: row.item_id as string,
    placeId: row.place_id as string,
    savedAt: row.saved_at as number,
  };
}

export async function createPlacement(itemId: string, placeId: string): Promise<Placement> {
  const db = await getDb();
  const id = generateId();
  const now = Date.now();
  await db.runAsync(
    'INSERT INTO placements (id, item_id, place_id, saved_at) VALUES (?, ?, ?, ?)',
    [id, itemId, placeId, now],
  );
  return { id, itemId, placeId, savedAt: now };
}

export async function deletePlacement(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM placements WHERE id = ?', [id]);
}

export async function listPlacementsForItem(itemId: string): Promise<Placement[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM placements WHERE item_id = ? ORDER BY saved_at DESC',
    [itemId],
  );
  return rows.map(rowToPlacement);
}

export async function listAllPlacements(): Promise<Placement[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM placements ORDER BY saved_at DESC',
  );
  return rows.map(rowToPlacement);
}
