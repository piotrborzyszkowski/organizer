import { getDb } from '../db/client';
import { syncPlaceToFts } from '../db/fts';

export interface Place {
  id: string;
  name: string;
  room?: string;
  notes?: string;
  photoUri?: string;
  parentPlaceId?: string;
  isFavorite: boolean;
  lastUsedAt?: number;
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
    isFavorite: (row.is_favorite as number) === 1,
    lastUsedAt: (row.last_used_at as number | null) ?? undefined,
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
    'INSERT INTO places (id, name, room, notes, photo_uri, parent_place_id, is_favorite, last_used_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)',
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
  const place: Place = {
    id,
    name: data.name,
    room: data.room,
    notes: data.notes,
    photoUri: data.photoUri,
    parentPlaceId: data.parentPlaceId,
    isFavorite: false,
    createdAt: now,
    updatedAt: now,
  };
  await syncPlaceToFts(place);
  return place;
}

export async function updatePlaceTimestamp(id: string): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  await db.runAsync('UPDATE places SET updated_at = ?, last_used_at = ? WHERE id = ?', [now, now, id]);
}

export async function markPlaceUsed(id: string): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  await db.runAsync('UPDATE places SET last_used_at = ? WHERE id = ?', [now, id]);
}

export async function togglePlaceFavorite(id: string, isFavorite: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE places SET is_favorite = ? WHERE id = ?', [isFavorite ? 1 : 0, id]);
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
  await syncPlaceToFts({ id, name: data.name, room: data.room, notes: data.notes });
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

export type SetPlaceParentResult = 'ok' | 'already-child' | 'cycle';

/**
 * Sets a place's parent. Returns 'already-child' if the parent is already set,
 * 'cycle' if the assignment would create a loop (parent is the place itself or a descendant).
 */
export async function setPlaceParent(
  placeId: string,
  newParentId: string,
  placesById: Map<string, Place>,
): Promise<SetPlaceParentResult> {
  if (placeId === newParentId) return 'cycle';
  const place = placesById.get(placeId);
  if (place && place.parentPlaceId === newParentId) return 'already-child';

  // Walk up from newParentId: if we ever hit placeId, it's a cycle.
  let cursor: Place | undefined = placesById.get(newParentId);
  const seen = new Set<string>();
  while (cursor) {
    if (cursor.id === placeId) return 'cycle';
    if (seen.has(cursor.id)) break;
    seen.add(cursor.id);
    cursor = cursor.parentPlaceId ? placesById.get(cursor.parentPlaceId) : undefined;
  }

  const db = await getDb();
  await db.runAsync(
    'UPDATE places SET parent_place_id = ?, updated_at = ? WHERE id = ?',
    [newParentId, Date.now(), placeId],
  );
  return 'ok';
}

/** Returns the ancestor chain from root down to (but not including) placeId. */
export function getAncestors(placeId: string, placesById: Map<string, Place>): Place[] {
  const ancestors: Place[] = [];
  let current = placesById.get(placeId);
  while (current?.parentPlaceId) {
    const parent = placesById.get(current.parentPlaceId);
    if (!parent) break;
    ancestors.unshift(parent);
    current = parent;
  }
  return ancestors;
}
