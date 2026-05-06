import React, { useMemo, useState } from 'react';
import * as FileSystem from 'expo-file-system';
import { ChoiceModal, ConfirmationModal } from './ChoiceModal';
import { PlacePicker } from './PlacePicker';
import { deletePlaceFromFts } from '../db/fts';
import { getDb } from '../db/client';
import type { Place } from '../repositories/places';
import type { Movement } from '../repositories/movements';
import { collectDescendantIds } from '../lib/placeSearch';

type Step =
  | { kind: 'idle' }
  | { kind: 'subplaces' }
  | { kind: 'subplaces-picker' }
  | { kind: 'items' }
  | { kind: 'items-picker' }
  | { kind: 'final' };

interface AffectedItem {
  itemId: string;
  currentPlaceId: string;
}

interface DeletePlaceFlowProps {
  /** Open the flow when the place id is set; null/undefined keeps it closed. */
  placeId: string | null;
  places: Place[];
  /** Map item id → latest in-hand movement (used to skip in-hand items from item resolution). */
  inHandMap: Map<string, Movement>;
  /** All placements; used to find items currently at the deletion subtree. */
  placements: Array<{ itemId: string; placeId: string; savedAt: number }>;
  onDismiss: () => void;
  onDeleted: (place: Place) => void;
}

export function DeletePlaceFlow({
  placeId,
  places,
  inHandMap,
  placements,
  onDismiss,
  onDeleted,
}: DeletePlaceFlowProps) {
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  // Pending resolutions; applied only on final confirm.
  const [subplacesResolution, setSubplacesResolution] =
    useState<{ type: 'delete' } | { type: 'move'; toId: string } | null>(null);
  const [itemsResolution, setItemsResolution] =
    useState<{ type: 'take-all' } | { type: 'move'; toId: string } | null>(null);

  const place = useMemo(
    () => (placeId ? places.find((p) => p.id === placeId) ?? null : null),
    [placeId, places],
  );

  const descendantIdSet = useMemo(
    () => (place ? collectDescendantIds(place.id, places) : new Set<string>()),
    [place, places],
  );

  // Items affected by the deletion: items whose latest placement is in the deletion subtree
  // (or, when the user chose to delete sub-places, in any descendant), and not currently in-hand.
  const affectedItems = useMemo<AffectedItem[]>(() => {
    if (!place) return [];
    const subtree =
      subplacesResolution?.type === 'move'
        ? new Set<string>([place.id]) // moved children carry their items
        : descendantIdSet;
    const latest = new Map<string, { placeId: string; savedAt: number }>();
    for (const p of placements) {
      const cur = latest.get(p.itemId);
      if (!cur || p.savedAt > cur.savedAt) {
        latest.set(p.itemId, { placeId: p.placeId, savedAt: p.savedAt });
      }
    }
    const out: AffectedItem[] = [];
    for (const [itemId, info] of latest) {
      if (inHandMap.has(itemId)) continue;
      if (subtree.has(info.placeId)) {
        out.push({ itemId, currentPlaceId: info.placeId });
      }
    }
    return out;
  }, [place, descendantIdSet, subplacesResolution, placements, inHandMap]);

  // Decide initial step exactly once per flow open: when placeId transitions
  // from null → non-null. Subsequent re-renders (e.g. parent refresh) must not
  // reset the user's progress.
  const prevPlaceIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!placeId) {
      if (prevPlaceIdRef.current !== null) {
        setStep({ kind: 'idle' });
        setSubplacesResolution(null);
        setItemsResolution(null);
        prevPlaceIdRef.current = null;
      }
      return;
    }
    if (prevPlaceIdRef.current === placeId) return;
    prevPlaceIdRef.current = placeId;
    const target = places.find((p) => p.id === placeId);
    if (!target) return;
    const hasChildren = places.some((p) => p.parentPlaceId === placeId);
    if (hasChildren) {
      setStep({ kind: 'subplaces' });
      return;
    }
    const subtree = collectDescendantIds(placeId, places);
    if (hasItemsAtSubtree(placements, subtree, inHandMap)) {
      setStep({ kind: 'items' });
    } else {
      setStep({ kind: 'final' });
    }
  }, [placeId, places, placements, inHandMap]);

  function abort() {
    setStep({ kind: 'idle' });
    setSubplacesResolution(null);
    setItemsResolution(null);
    onDismiss();
  }

  function advanceFromSubplaces() {
    if (affectedItems.length > 0) {
      setStep({ kind: 'items' });
    } else {
      setStep({ kind: 'final' });
    }
  }

  function advanceFromItems() {
    setStep({ kind: 'final' });
  }

  async function commitDelete() {
    if (!place) return;
    const placesToDelete = new Set<string>([place.id]);
    if (subplacesResolution?.type === 'delete') {
      for (const id of descendantIdSet) placesToDelete.add(id);
    }
    const idList = Array.from(placesToDelete);
    const placeholders = idList.map(() => '?').join(',');

    const db = await getDb();
    const photoUris: string[] = [];

    await db.withTransactionAsync(async () => {
      // 1. Reparent direct children if user chose to move sub-places.
      if (subplacesResolution?.type === 'move') {
        await db.runAsync(
          'UPDATE places SET parent_place_id = ?, updated_at = ? WHERE parent_place_id = ?',
          [subplacesResolution.toId, Date.now(), place.id],
        );
      }

      // 2. Resolve affected items (per-item).
      const now = Date.now();
      if (itemsResolution?.type === 'take-all') {
        for (const it of affectedItems) {
          await db.runAsync(
            `INSERT INTO item_movements (id, item_id, from_place_id, to_place_id, state, taken_from_place_id, created_at)
             VALUES (?, ?, ?, NULL, 'in_hand', ?, ?)`,
            [makeId(), it.itemId, it.currentPlaceId, it.currentPlaceId, now],
          );
        }
      } else if (itemsResolution?.type === 'move') {
        for (const it of affectedItems) {
          await db.runAsync(
            `INSERT INTO item_movements (id, item_id, from_place_id, to_place_id, state, taken_from_place_id, created_at)
             VALUES (?, ?, ?, ?, 'placed', NULL, ?)`,
            [makeId(), it.itemId, it.currentPlaceId, itemsResolution.toId, now],
          );
          await db.runAsync(
            'INSERT INTO placements (id, item_id, place_id, saved_at) VALUES (?, ?, ?, ?)',
            [makeId(), it.itemId, itemsResolution.toId, now],
          );
        }
      }

      // 3. Collect photo URIs to delete from disk after commit.
      const rows = await db.getAllAsync<{ photo_uri: string | null }>(
        `SELECT photo_uri FROM places WHERE id IN (${placeholders}) AND photo_uri IS NOT NULL`,
        idList,
      );
      for (const r of rows) {
        if (r.photo_uri) photoUris.push(r.photo_uri);
      }

      // 4. Hard-delete: clean up references first, then the places themselves.
      await db.runAsync(`DELETE FROM placements WHERE place_id IN (${placeholders})`, idList);
      await db.runAsync(
        `UPDATE item_movements SET to_place_id = NULL WHERE to_place_id IN (${placeholders})`,
        idList,
      );
      await db.runAsync(
        `UPDATE item_movements SET from_place_id = NULL WHERE from_place_id IN (${placeholders})`,
        idList,
      );
      await db.runAsync(
        `UPDATE item_movements SET taken_from_place_id = NULL WHERE taken_from_place_id IN (${placeholders})`,
        idList,
      );
      await db.runAsync(`DELETE FROM places WHERE id IN (${placeholders})`, idList);
    });

    for (const id of idList) {
      await deletePlaceFromFts(id);
    }
    await Promise.all(
      photoUris.map((uri) => FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {})),
    );

    setStep({ kind: 'idle' });
    setSubplacesResolution(null);
    setItemsResolution(null);
    onDeleted(place);
  }

  if (!place) return null;

  // Sub-places modal
  if (step.kind === 'subplaces') {
    return (
      <ChoiceModal
        visible
        title="This place contains sub-places"
        body="Choose what to do with the sub-places before deleting this place."
        onRequestClose={abort}
        actions={[
          {
            label: 'Delete all sub-places',
            variant: 'destructive',
            onPress: () => {
              setSubplacesResolution({ type: 'delete' });
              advanceFromSubplaces();
            },
          },
          {
            label: 'Move sub-places',
            variant: 'neutral',
            onPress: () => setStep({ kind: 'subplaces-picker' }),
          },
          { label: 'Cancel', variant: 'secondary', onPress: abort },
        ]}
      />
    );
  }

  if (step.kind === 'subplaces-picker') {
    return (
      <PlacePicker
        places={places}
        title="Move sub-places to"
        excludePlaceIds={descendantIdSet}
        mode="confirm-via-footer"
        footerLabel="Move sub-places"
        onSelect={(p) => {
          setSubplacesResolution({ type: 'move', toId: p.id });
          advanceFromSubplaces();
        }}
        onDismiss={() => setStep({ kind: 'subplaces' })}
      />
    );
  }

  if (step.kind === 'items') {
    return (
      <ChoiceModal
        visible
        title="This place contains items"
        body="Choose what to do with the items before deleting this place."
        onRequestClose={abort}
        actions={[
          {
            label: 'Take all items to hand',
            variant: 'primary',
            onPress: () => {
              setItemsResolution({ type: 'take-all' });
              advanceFromItems();
            },
          },
          {
            label: 'Move items',
            variant: 'neutral',
            onPress: () => setStep({ kind: 'items-picker' }),
          },
          { label: 'Cancel', variant: 'secondary', onPress: abort },
        ]}
      />
    );
  }

  if (step.kind === 'items-picker') {
    return (
      <PlacePicker
        places={places}
        title="Move items to"
        excludePlaceIds={descendantIdSet}
        mode="confirm-via-footer"
        footerLabel="Move items"
        onSelect={(p) => {
          setItemsResolution({ type: 'move', toId: p.id });
          advanceFromItems();
        }}
        onDismiss={() => setStep({ kind: 'items' })}
      />
    );
  }

  if (step.kind === 'final') {
    return (
      <ConfirmationModal
        visible
        title="Delete place?"
        body="This will permanently remove this place."
        primaryLabel="Delete place"
        primaryVariant="destructive"
        onPrimary={commitDelete}
        onSecondary={abort}
      />
    );
  }

  return null;
}

function hasItemsAtSubtree(
  placements: Array<{ itemId: string; placeId: string; savedAt: number }>,
  subtree: ReadonlySet<string>,
  inHandMap: Map<string, Movement>,
): boolean {
  const latest = new Map<string, { placeId: string; savedAt: number }>();
  for (const p of placements) {
    const cur = latest.get(p.itemId);
    if (!cur || p.savedAt > cur.savedAt) {
      latest.set(p.itemId, { placeId: p.placeId, savedAt: p.savedAt });
    }
  }
  for (const [itemId, info] of latest) {
    if (inHandMap.has(itemId)) continue;
    if (subtree.has(info.placeId)) return true;
  }
  return false;
}

function makeId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}
