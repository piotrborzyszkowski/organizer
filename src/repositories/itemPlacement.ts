import { getDb } from '../db/client';
import { deleteMovement } from './movements';
import { deletePlacement } from './placements';
import { markPlaceUsed } from './places';

function generateId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export interface PlaceResult {
  itemId: string;
  movementId: string;
  placementId: string;
}

/** Place a single item at placeId (works for in-hand→placed or placed-elsewhere→placed). */
export async function placeItemHere(itemId: string, placeId: string): Promise<PlaceResult> {
  const db = await getDb();
  const movementId = generateId();
  const placementId = generateId();
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO item_movements (id, item_id, from_place_id, to_place_id, state, taken_from_place_id, created_at)
       VALUES (?, ?, NULL, ?, 'placed', NULL, ?)`,
      [movementId, itemId, placeId, now],
    );
    await db.runAsync(
      `INSERT INTO placements (id, item_id, place_id, saved_at) VALUES (?, ?, ?, ?)`,
      [placementId, itemId, placeId, now],
    );
  });
  await markPlaceUsed(placeId);
  return { itemId, movementId, placementId };
}

/** Place multiple items atomically — all succeed or all fail. */
export async function placeAllItemsHere(itemIds: string[], placeId: string): Promise<PlaceResult[]> {
  const db = await getDb();
  const now = Date.now();
  const results: PlaceResult[] = [];
  await db.withTransactionAsync(async () => {
    for (const itemId of itemIds) {
      const movementId = generateId();
      const placementId = generateId();
      await db.runAsync(
        `INSERT INTO item_movements (id, item_id, from_place_id, to_place_id, state, taken_from_place_id, created_at)
         VALUES (?, ?, NULL, ?, 'placed', NULL, ?)`,
        [movementId, itemId, placeId, now],
      );
      await db.runAsync(
        `INSERT INTO placements (id, item_id, place_id, saved_at) VALUES (?, ?, ?, ?)`,
        [placementId, itemId, placeId, now],
      );
      results.push({ itemId, movementId, placementId });
    }
  });
  await markPlaceUsed(placeId);
  return results;
}

/** Undo one or more placements (deletes both movement and placement rows). */
export async function undoPlaceItemHere(results: PlaceResult | PlaceResult[]): Promise<void> {
  const arr = Array.isArray(results) ? results : [results];
  for (const { movementId, placementId } of arr) {
    await deleteMovement(movementId);
    await deletePlacement(placementId);
  }
}
