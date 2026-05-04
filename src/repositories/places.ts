import { getDb } from '../db/client';

export interface Place {
  id: string;
  name: string;
  room?: string;
  notes?: string;
  photoUri?: string;
  parentPlaceId?: string;
  createdAt: number;
  updatedAt: number;
}

function generateId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function rowToPlace(row: Record<string, unknown>): Place {
  return {
    id: row.id as string,
    name: row.name as string,
    room: (row.room as string | null) ?? undefined,
    notes: (row.notes as string | null) ?? undefined,
    photoUri: (row.photo_uri as string | null) ?? undefined,
    parentPlaceId: (row.parent_place_id as string | null) ?? undefined,
    createdAt: row.created_at as number,
    updatedAt: row.updated_at as number,
  };
}

export async function createPlace(data: {
  name: string;
  room?: string;
  notes?: string;
  photoUri?: string;
  parentPlaceId?: string;
}): Promise<Place> {
  const db = await getDb();
  const id = generateId();
  const now = Date.now();
  await db.runAsync(
    'INSERT INTO places (id, name, room, notes, photo_uri, parent_place_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [
      id,
      data.name,
      data.room ?? null,
      data.notes ?? null,
      data.photoUri ?? null,
      data.parentPlaceId ?? null,
      now,
      now,
    ],
  );
  return {
    id,
    name: data.name,
    room: data.room,
    notes: data.notes,
    photoUri: data.photoUri,
    parentPlaceId: data.parentPlaceId,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updatePlaceTimestamp(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE places SET updated_at = ? WHERE id = ?', [Date.now(), id]);
}

export async function updatePlace(
  id: string,
  data: {
    name: string;
    room?: string;
    notes?: string;
    photoUri?: string;
    parentPlaceId?: string;
  },
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE places SET name = ?, room = ?, notes = ?, photo_uri = ?, parent_place_id = ?, updated_at = ? WHERE id = ?',
    [
      data.name,
      data.room ?? null,
      data.notes ?? null,
      data.photoUri ?? null,
      data.parentPlaceId ?? null,
      Date.now(),
      id,
    ],
  );
}

export async function listAllPlaces(): Promise<Place[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM places ORDER BY updated_at DESC',
  );
  return rows.map(rowToPlace);
}

export async function getPlaceById(id: string): Promise<Place | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM places WHERE id = ?',
    [id],
  );
  return row ? rowToPlace(row) : null;
}
