import { getDb } from '../db/client';

function generateId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}
import type { Item } from './items';
import type { Place } from './places';

export type MovementState = 'placed' | 'in_hand';

export interface Movement {
  id: string;
  itemId: string;
  fromPlaceId: string | null;
  toPlaceId: string | null;
  state: MovementState;
  takenFromPlaceId: string | null;
  createdAt: number;
}

interface MovementRow {
  id: string;
  item_id: string;
  from_place_id: string | null;
  to_place_id: string | null;
  state: MovementState;
  taken_from_place_id: string | null;
  created_at: number;
}

function rowToMovement(row: MovementRow): Movement {
  return {
    id: row.id,
    itemId: row.item_id,
    fromPlaceId: row.from_place_id,
    toPlaceId: row.to_place_id,
    state: row.state,
    takenFromPlaceId: row.taken_from_place_id,
    createdAt: row.created_at,
  };
}

export interface ItemWithMovement extends Item {
  movement: Movement;
  takenFromPlace?: Place;
}

/** Get the latest movement row for an item, or null if no movements exist. */
export async function getLatestMovement(itemId: string): Promise<Movement | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<MovementRow>(
    `SELECT * FROM item_movements WHERE item_id = ? ORDER BY created_at DESC LIMIT 1`,
    [itemId],
  );
  return row ? rowToMovement(row) : null;
}

/** Take an item (mark as in_hand). No-op if already in_hand. Returns the new movement. */
export async function take(itemId: string, fromPlaceId: string | null): Promise<Movement> {
  const db = await getDb();
  const id = generateId();
  const now = Date.now();
  await db.runAsync(
    `INSERT INTO item_movements (id, item_id, from_place_id, to_place_id, state, taken_from_place_id, created_at)
     VALUES (?, ?, ?, NULL, 'in_hand', ?, ?)`,
    [id, itemId, fromPlaceId, fromPlaceId, now],
  );
  return {
    id,
    itemId,
    fromPlaceId,
    toPlaceId: null,
    state: 'in_hand',
    takenFromPlaceId: fromPlaceId,
    createdAt: now,
  };
}

/** Take multiple items in a single transaction. */
export async function takeMany(
  items: Array<{ itemId: string; fromPlaceId: string | null }>,
): Promise<Movement[]> {
  const db = await getDb();
  const now = Date.now();
  const movements: Movement[] = [];
  await db.withTransactionAsync(async () => {
    for (const { itemId, fromPlaceId } of items) {
      const id = generateId();
      await db.runAsync(
        `INSERT INTO item_movements (id, item_id, from_place_id, to_place_id, state, taken_from_place_id, created_at)
         VALUES (?, ?, ?, NULL, 'in_hand', ?, ?)`,
        [id, itemId, fromPlaceId, fromPlaceId, now],
      );
      movements.push({
        id,
        itemId,
        fromPlaceId,
        toPlaceId: null,
        state: 'in_hand',
        takenFromPlaceId: fromPlaceId,
        createdAt: now,
      });
    }
  });
  return movements;
}

/** Return an in-hand item to its remembered place. Returns the new movement. */
export async function returnToRemembered(itemId: string): Promise<Movement & { resolvedPlaceId: string | null }> {
  const db = await getDb();
  const latest = await getLatestMovement(itemId);
  const targetPlaceId = latest?.takenFromPlaceId ?? null;

  const id = generateId();
  const now = Date.now();
  await db.runAsync(
    `INSERT INTO item_movements (id, item_id, from_place_id, to_place_id, state, taken_from_place_id, created_at)
     VALUES (?, ?, NULL, ?, 'placed', NULL, ?)`,
    [id, itemId, targetPlaceId, now],
  );
  return {
    id,
    itemId,
    fromPlaceId: null,
    toPlaceId: targetPlaceId,
    state: 'placed',
    takenFromPlaceId: null,
    createdAt: now,
    resolvedPlaceId: targetPlaceId,
  };
}

/** Place an in-hand item at a new location. */
export async function placeElsewhere(itemId: string, newPlaceId: string): Promise<Movement> {
  const db = await getDb();
  const id = generateId();
  const now = Date.now();
  await db.runAsync(
    `INSERT INTO item_movements (id, item_id, from_place_id, to_place_id, state, taken_from_place_id, created_at)
     VALUES (?, ?, NULL, ?, 'placed', NULL, ?)`,
    [id, itemId, newPlaceId, now],
  );
  return {
    id,
    itemId,
    fromPlaceId: null,
    toPlaceId: newPlaceId,
    state: 'placed',
    takenFromPlaceId: null,
    createdAt: now,
  };
}

/** Delete a movement row (for undo). */
export async function deleteMovement(movementId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM item_movements WHERE id = ?`, [movementId]);
}

/** Get IDs of all items currently in-hand. */
export async function listInHandItemIds(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ item_id: string; max_created_at: number }>(
    `SELECT item_id, MAX(created_at) as max_created_at
     FROM item_movements
     GROUP BY item_id
     HAVING state = (
       SELECT state FROM item_movements im2
       WHERE im2.item_id = item_movements.item_id
       ORDER BY created_at DESC
       LIMIT 1
     ) AND state = 'in_hand'`,
  );
  return rows.map((r) => r.item_id);
}

/** Get the latest movement for each item that is in-hand, keyed by itemId. */
export async function getInHandMovementsMap(): Promise<Map<string, Movement>> {
  const db = await getDb();
  // Get the latest movement per item, filtered to only in_hand state
  const rows = await db.getAllAsync<MovementRow>(
    `SELECT m.*
     FROM item_movements m
     INNER JOIN (
       SELECT item_id, MAX(created_at) as max_ts
       FROM item_movements
       GROUP BY item_id
     ) latest ON m.item_id = latest.item_id AND m.created_at = latest.max_ts
     WHERE m.state = 'in_hand'`,
  );
  const map = new Map<string, Movement>();
  for (const row of rows) {
    map.set(row.item_id, rowToMovement(row));
  }
  return map;
}

/** Get the movement state for a single item (null = no movement recorded, defaults to 'placed'). */
export async function getItemMovementState(itemId: string): Promise<Movement | null> {
  return getLatestMovement(itemId);
}

/** Get all in-hand movements for items taken from a specific place. */
export async function getInHandFromPlace(placeId: string): Promise<Movement[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<MovementRow>(
    `SELECT m.*
     FROM item_movements m
     INNER JOIN (
       SELECT item_id, MAX(created_at) as max_ts
       FROM item_movements
       GROUP BY item_id
     ) latest ON m.item_id = latest.item_id AND m.created_at = latest.max_ts
     WHERE m.state = 'in_hand' AND m.taken_from_place_id = ?`,
    [placeId],
  );
  return rows.map(rowToMovement);
}

/** Get all movements for a single item (history), newest first. */
export async function listMovementsForItem(itemId: string): Promise<Movement[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<MovementRow>(
    `SELECT * FROM item_movements WHERE item_id = ? ORDER BY created_at DESC`,
    [itemId],
  );
  return rows.map(rowToMovement);
}
