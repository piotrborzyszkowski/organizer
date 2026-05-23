import React, { useState, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Image,
  TouchableOpacity,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import { router, useLocalSearchParams, Stack, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useDataStore } from '../../src/stores/useDataStore';
import { togglePlaceFavorite, setPlaceParent } from '../../src/repositories/places';
import {
  take,
  takeMany,
  returnToRemembered,
  deleteMovement,
  Movement,
} from '../../src/repositories/movements';
import { createPlacement } from '../../src/repositories/placements';
import { markPlaceUsed } from '../../src/repositories/places';
import {
  placeItemHere,
  placeAllItemsHere,
  undoPlaceItemHere,
} from '../../src/repositories/itemPlacement';
import { Button } from '../../src/ui/Button';
import { IconButton } from '../../src/ui/IconButton';
import { NoPhotoPlaceholder } from '../../src/ui/NoPhotoPlaceholder';
import { EntityCard } from '../../src/ui/EntityCard';
import { EmptyState } from '../../src/ui/EmptyState';
import { Toast } from '../../src/ui/Toast';
import { DeletePlaceFlow } from '../../src/ui/DeletePlaceFlow';
import { PutItemHereSheet } from '../../src/ui/PutItemHereSheet';
import { PlacePicker } from '../../src/ui/PlacePicker';
import { FullScreenPhotoPreview } from '../../src/ui/FullScreenPhotoPreview';
import { setPendingToast, consumePendingToast } from '../../src/stores/pendingToast';
import { colors, spacing, radius, typography } from '../../src/theme/tokens';
import { formatRelativeTime } from '../../src/utils/time';
import { formatPlaceLabel } from '../../src/utils/placeLabel';
import type { Item } from '../../src/repositories/items';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface ReadyItem {
  item: Item;
  movement: Movement;
  sourcePlace: { id: string; name: string; parentPlaceId?: string } | undefined;
}

export default function PlaceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const placeId = Array.isArray(id) ? id[0] : id;

  const { places, searchIndex, items, placements, refresh, inHandMap } = useDataStore();

  const place = places.find((p) => p.id === placeId);
  const placesById = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const innerPlaces = useMemo(
    () => places.filter((p) => p.parentPlaceId === placeId),
    [places, placeId],
  );

  // Items whose latest movement is 'placed' at this place (not in-hand)
  const itemsHere = useMemo(() => {
    return searchIndex
      .filter((item) => item.currentPlaceId === placeId && !inHandMap.has(item.id))
      .sort((a, b) => (b.latestPlacementAt ?? 0) - (a.latestPlacementAt ?? 0));
  }, [searchIndex, placeId, inHandMap]);

  // Items taken from somewhere else and now in-hand — eligible for "Put here"
  const readyToPutHere = useMemo((): ReadyItem[] => {
    const result: ReadyItem[] = [];
    for (const [itemId, movement] of inHandMap.entries()) {
      if (movement.takenFromPlaceId === placeId) continue;
      const item = items.find((i) => i.id === itemId);
      if (!item) continue;
      const sourcePlace = movement.takenFromPlaceId
        ? placesById.get(movement.takenFromPlaceId)
        : undefined;
      result.push({ item, movement, sourcePlace });
    }
    return result;
  }, [inHandMap, placeId, items, placesById]);

  // Items in-hand that were taken from this place
  const takenFromHere = useMemo(() => {
    const result: { item: Item; movement: Movement }[] = [];
    for (const [itemId, movement] of inHandMap.entries()) {
      if (movement.takenFromPlaceId !== placeId) continue;
      const item = items.find((i) => i.id === itemId);
      if (!item) continue;
      result.push({ item, movement });
    }
    return result;
  }, [inHandMap, placeId, items]);

  const [innerOpen, setInnerOpen] = useState(false);
  const [takenOpen, setTakenOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [deleteFlowPlaceId, setDeleteFlowPlaceId] = useState<string | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [photoPreviewVisible, setPhotoPreviewVisible] = useState(false);
  const [innerPlacePickerVisible, setInnerPlacePickerVisible] = useState(false);

  // Undo handler — stores the async rollback logic; updated before each toast show
  const undoActionRef = useRef<(() => Promise<void>) | null>(null);

  useFocusEffect(
    useCallback(() => {
      // Refresh store so inHandMap is current when returning from other screens
      refresh();
      const pending = consumePendingToast();
      if (pending) {
        setToastMessage(pending);
        setToastVisible(true);
      }
    }, [placeId]), // eslint-disable-line react-hooks/exhaustive-deps
  );

  async function handleToggleFavorite() {
    if (!place) return;
    await togglePlaceFavorite(place.id, !place.isFavorite);
    await refresh();
  }

  const selectionMode = selectedIds.size > 0;

  function toggleSelect(itemId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  async function handleTakeSingle(itemId: string, itemName: string) {
    const movement = await take(itemId, placeId);
    await refresh();
    undoActionRef.current = async () => {
      await deleteMovement(movement.id);
    };
    setToastMessage(`In hand · ${itemName}`);
    setToastVisible(true);
  }

  async function handleTakeSelected() {
    const ids = Array.from(selectedIds);
    const payload = ids.map((itemId) => ({ itemId, fromPlaceId: placeId }));
    const movements = await takeMany(payload);
    setSelectedIds(new Set());
    await refresh();
    const movementIds = movements.map((m) => m.id);
    undoActionRef.current = async () => {
      for (const mid of movementIds) await deleteMovement(mid);
    };
    setToastMessage(`${ids.length} item${ids.length > 1 ? 's' : ''} in hand`);
    setToastVisible(true);
  }

  async function handleUndo() {
    await undoActionRef.current?.();
    undoActionRef.current = null;
    await refresh();
    setToastVisible(false);
  }

  async function handlePutHere({ item, movement }: ReadyItem) {
    try {
      const result = await placeItemHere(item.id, placeId);
      await refresh();
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      undoActionRef.current = async () => {
        await undoPlaceItemHere(result);
      };
      setToastMessage(`Placed in ${place?.name ?? 'here'}`);
      setToastVisible(true);
    } catch {
      setToastMessage("Couldn't place item — try again");
      setToastVisible(true);
    }
  }

  async function handlePutAll() {
    if (!place) return;
    const ids = readyToPutHere.map(({ item }) => item.id);
    try {
      const results = await placeAllItemsHere(ids, placeId);
      await refresh();
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      undoActionRef.current = async () => {
        await undoPlaceItemHere(results);
      };
      setToastMessage(`Placed ${results.length} items in ${place.name}`);
      setToastVisible(true);
    } catch {
      setToastMessage("Couldn't place items — try again");
      setToastVisible(true);
    }
  }

  async function handleAddInnerPlaceExisting(selected: { id: string; name: string }) {
    if (!place) return;
    setInnerPlacePickerVisible(false);
    try {
      const result = await setPlaceParent(selected.id, place.id, placesById);
      if (result === 'already-child') {
        setToastMessage('This place is already inside this parent');
        setToastVisible(true);
        return;
      }
      if (result === 'cycle') {
        setToastMessage("Couldn't add this place. Try again.");
        setToastVisible(true);
        return;
      }
      await refresh();
      setInnerOpen(true);
      setToastMessage('Inner place added');
      setToastVisible(true);
    } catch {
      setToastMessage("Couldn't add this place. Try again.");
      setToastVisible(true);
    }
  }

  function handleCreateNewInnerPlace(defaultName?: string) {
    if (!place) return;
    setInnerPlacePickerVisible(false);
    router.push({
      pathname: '/new-place',
      params: {
        parentId: place.id,
        parentName: place.name,
        ...(defaultName ? { defaultName } : {}),
      },
    });
  }

  async function handleReturnFromHere(movement: Movement, itemName: string) {
    const result = await returnToRemembered(movement.itemId);
    if (result.resolvedPlaceId) {
      await createPlacement(movement.itemId, result.resolvedPlaceId);
      await markPlaceUsed(result.resolvedPlaceId);
    }
    await refresh();
    const targetPlace = result.resolvedPlaceId ? placesById.get(result.resolvedPlaceId) : undefined;
    const label = targetPlace ? formatPlaceLabel(targetPlace, placesById) : 'its place';
    undoActionRef.current = async () => {
      await deleteMovement(result.id);
    };
    setToastMessage(`Returned to ${label}`);
    setToastVisible(true);
  }

  function toggleInner() {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setInnerOpen((v) => !v);
  }

  function toggleTaken() {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setTakenOpen((v) => !v);
  }

  if (!place) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFoundText}>Place not found</Text>
      </View>
    );
  }

  const placeLabel = formatPlaceLabel(place, placesById);

  return (
    <>
      <Stack.Screen
        options={{
          title: place.name,
          headerRight: () => (
            <View style={styles.headerRight}>
              <TouchableOpacity onPress={handleToggleFavorite} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons
                  name={place.isFavorite ? 'star' : 'star-outline'}
                  size={22}
                  color={place.isFavorite ? colors.accent : colors.textSecondary}
                />
              </TouchableOpacity>
              <IconButton
                name="pencil-outline"
                onPress={() => router.push({ pathname: '/edit-place', params: { id: place.id } })}
              />
              <IconButton
                name="trash-outline"
                color={colors.textTertiary}
                onPress={() => setDeleteFlowPlaceId(place.id)}
              />
            </View>
          ),
        }}
      />

      {selectionMode ? (
        <View style={styles.selectionBar}>
          <Text style={styles.selectionCount}>{selectedIds.size} selected</Text>
          <TouchableOpacity onPress={handleTakeSelected} style={styles.selectionAction}>
            <Text style={styles.selectionActionText}>Take selected</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setSelectedIds(new Set())} style={styles.selectionAction}>
            <Text style={styles.selectionCancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Place photo — tap to preview (read-only; edits go through /edit-place) */}
        <View style={styles.photoSection}>
          {place.photoUri ? (
            <TouchableOpacity
              onPress={() => setPhotoPreviewVisible(true)}
              activeOpacity={0.9}
              accessibilityLabel="Open photo preview"
              accessibilityRole="imagebutton"
            >
              <Image source={{ uri: place.photoUri }} style={styles.photo} />
            </TouchableOpacity>
          ) : (
            <NoPhotoPlaceholder size={120} />
          )}
        </View>

        {/* Place meta */}
        <View style={styles.metaCard}>
          <Text style={styles.placeName}>{place.name}</Text>
          {place.parentPlaceId ? (
            <Text style={styles.placeBreadcrumb}>{placeLabel}</Text>
          ) : place.room ? (
            <Text style={styles.placeRoom}>{place.room}</Text>
          ) : null}
          {place.notes ? <Text style={styles.placeNotes}>{place.notes}</Text> : null}
        </View>

        {/* Primary actions */}
        <View style={styles.actionsRow}>
          <View style={styles.primaryActionWrap}>
            <Button
              label="Add item here"
              onPress={() => setSheetVisible(true)}
            />
          </View>
          <TouchableOpacity
            style={styles.secondaryAction}
            onPress={() => setInnerPlacePickerVisible(true)}
            activeOpacity={0.7}
            accessibilityLabel="Add inner place"
            accessibilityRole="button"
          >
            <Text style={styles.secondaryActionText}>Add inner place</Text>
          </TouchableOpacity>
        </View>

        {/* Ready to put here section — only when eligible items exist */}
        {readyToPutHere.length > 0 ? (
          <View style={styles.readyCard}>
            <View style={styles.readyHeader}>
              <View style={styles.readyTitleRow}>
                <Text style={styles.readyTitle}>Ready to put here</Text>
                <Text style={styles.readyCount}> ({readyToPutHere.length})</Text>
              </View>
              {readyToPutHere.length >= 2 ? (
                <TouchableOpacity onPress={handlePutAll} hitSlop={8}>
                  <Text style={styles.putAllText}>Put all here</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            {readyToPutHere.map((entry) => {
              const sourceLabel = entry.sourcePlace
                ? `From ${formatPlaceLabel(entry.sourcePlace, placesById)}`
                : null;
              return (
                <TouchableOpacity
                  key={entry.item.id}
                  style={styles.readyRow}
                  onPress={() => router.push(`/item/${entry.item.id}`)}
                  activeOpacity={0.7}
                >
                  <View style={styles.readyThumb}>
                    {entry.item.photoUri ? (
                      <Image source={{ uri: entry.item.photoUri }} style={styles.readyThumbImage} />
                    ) : (
                      <NoPhotoPlaceholder size={44} />
                    )}
                  </View>
                  <View style={styles.readyInfo}>
                    <Text style={styles.readyItemName} numberOfLines={1}>{entry.item.name}</Text>
                    {sourceLabel ? <Text style={styles.readyFromLabel} numberOfLines={1}>{sourceLabel}</Text> : null}
                  </View>
                  <TouchableOpacity
                    style={styles.putHereBtn}
                    onPress={() => handlePutHere(entry)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 4 }}
                  >
                    <Text style={styles.putHereBtnText}>Put here</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}

        {/* Items here section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {itemsHere.length === 0
              ? 'Nothing here yet'
              : itemsHere.length === 1
                ? '1 item here'
                : `${itemsHere.length} items here`}
          </Text>

          {itemsHere.length === 0 ? (
            <EmptyState
              title=""
              subtitle="Add an item to this place and it will appear here."
            />
          ) : (
            itemsHere.map((item) => (
              <View key={item.id} style={selectedIds.has(item.id) ? styles.selectedRow : undefined}>
                <View style={styles.itemRowWrap}>
                  <View style={styles.itemCardFlex}>
                    <EntityCard
                      title={item.name}
                      meta={
                        item.latestPlacementAt
                          ? `Saved ${formatRelativeTime(item.latestPlacementAt)}`
                          : undefined
                      }
                      photoUri={item.currentPlacePhotoUri}
                      onPress={() =>
                        selectionMode ? toggleSelect(item.id) : router.push(`/item/${item.id}`)
                      }
                      onLongPress={() => setSelectedIds(new Set([item.id]))}
                    />
                  </View>
                  {!selectionMode ? (
                    <TouchableOpacity
                      style={styles.takeIconBtn}
                      onPress={() => handleTakeSingle(item.id, item.name)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="arrow-up-circle-outline" size={24} color={colors.textSecondary} />
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            ))
          )}
        </View>

        {/* Taken from here section — collapsed by default */}
        {takenFromHere.length > 0 ? (
          <View style={styles.accordionCard}>
            <TouchableOpacity style={styles.accordionHeader} onPress={toggleTaken} activeOpacity={0.7}>
              <Text style={styles.accordionTitleTaken}>
                Taken from here{' '}
                <Text style={styles.accordionCount}>· {takenFromHere.length}</Text>
              </Text>
              <Ionicons
                name={takenOpen ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={colors.textSecondary}
              />
            </TouchableOpacity>
            {takenOpen ? (
              <View style={styles.accordionBody}>
                {takenFromHere.map(({ item, movement }) => (
                  <View key={movement.id} style={styles.takenRow}>
                    <TouchableOpacity
                      style={styles.takenRowContent}
                      onPress={() => router.push(`/item/${item.id}`)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.takenPill}>
                        <Text style={styles.takenPillText}>In hand</Text>
                      </View>
                      <Text style={styles.takenItemName}>{item.name}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.returnButton}
                      onPress={() => handleReturnFromHere(movement, item.name)}
                    >
                      <Text style={styles.returnButtonText}>Return</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Inner places accordion */}
        <View style={styles.accordionCard}>
          <TouchableOpacity style={styles.accordionHeader} onPress={toggleInner} activeOpacity={0.7}>
            <Text style={styles.accordionTitle}>
              Inner places{' '}
              {innerPlaces.length > 0 ? (
                <Text style={styles.accordionCount}>· {innerPlaces.length}</Text>
              ) : null}
            </Text>
            <Ionicons
              name={innerOpen ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={colors.textSecondary}
            />
          </TouchableOpacity>
          {innerOpen ? (
            <View style={styles.accordionBody}>
              {innerPlaces.length === 0 ? (
                <View style={styles.innerEmpty}>
                  <Text style={styles.innerEmptyText}>No inner places yet</Text>
                  <TouchableOpacity onPress={() => setInnerPlacePickerVisible(true)}>
                    <Text style={styles.innerEmptyAction}>+ Add inner place</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                innerPlaces.map((child) => (
                  <EntityCard
                    key={child.id}
                    title={child.name}
                    subtitle={child.room ?? undefined}
                    photoUri={child.photoUri}
                    onPress={() => router.push(`/place/${child.id}`)}
                  />
                ))
              )}
            </View>
          ) : null}
        </View>
      </ScrollView>

      <Toast
        message={toastMessage}
        visible={toastVisible}
        onDismiss={() => {
          setToastVisible(false);
          undoActionRef.current = null;
        }}
        onUndo={undoActionRef.current ? handleUndo : undefined}
      />

      <PutItemHereSheet
        visible={sheetVisible}
        placeId={placeId}
        placeName={placeLabel}
        onDismiss={() => setSheetVisible(false)}
      />

      <DeletePlaceFlow
        placeId={deleteFlowPlaceId}
        places={places}
        inHandMap={inHandMap}
        placements={placements}
        onDismiss={() => setDeleteFlowPlaceId(null)}
        onDeleted={async () => {
          setDeleteFlowPlaceId(null);
          setPendingToast('Place deleted');
          await refresh();
          router.back();
        }}
      />

      {innerPlacePickerVisible ? (
        <PlacePicker
          places={places}
          title="Add inner place"
          excludePlaceIds={
            new Set<string>([
              place.id,
              ...innerPlaces.map((p) => p.id),
            ])
          }
          onSelect={handleAddInnerPlaceExisting}
          onCreateNew={handleCreateNewInnerPlace}
          onDismiss={() => setInnerPlacePickerVisible(false)}
          autoFocusSearch
        />
      ) : null}

      <FullScreenPhotoPreview
        visible={photoPreviewVisible}
        uri={place.photoUri ?? null}
        onDismiss={() => setPhotoPreviewVisible(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFoundText: { ...typography.body, color: colors.textTertiary },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  photoSection: { alignItems: 'center' },
  photo: { width: 120, height: 120, borderRadius: radius.md, resizeMode: 'cover' },
  metaCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  placeName: { ...typography.h2, color: colors.textPrimary },
  placeBreadcrumb: { ...typography.body, color: colors.textSecondary },
  placeRoom: { ...typography.body, color: colors.textSecondary },
  placeNotes: { ...typography.bodySmall, color: colors.textSecondary, marginTop: spacing.xs },
  // Primary actions row
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  primaryActionWrap: { flex: 1 },
  secondaryAction: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  secondaryActionText: {
    ...typography.label,
    color: colors.accent,
    fontWeight: '600',
  },
  // Ready to put here
  readyCard: {
    backgroundColor: colors.accentLight,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  readyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  readyTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  readyTitle: { ...typography.h3, color: colors.textPrimary },
  readyCount: { ...typography.h3, color: colors.textSecondary },
  putAllText: { ...typography.label, color: colors.accent, fontWeight: '600' },
  readyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  readyThumb: { width: 44, height: 44 },
  readyThumbImage: { width: 44, height: 44, borderRadius: radius.sm, resizeMode: 'cover' },
  readyInfo: { flex: 1, gap: 2 },
  readyItemName: { ...typography.body, fontWeight: '500', color: colors.textPrimary },
  readyFromLabel: { ...typography.caption, color: colors.textSecondary },
  putHereBtn: {
    backgroundColor: colors.accent,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  putHereBtnText: { ...typography.label, color: colors.white, fontWeight: '600' },
  // Items section
  section: { gap: spacing.sm },
  sectionTitle: { ...typography.h3, color: colors.textPrimary },
  itemRowWrap: { flexDirection: 'row', alignItems: 'center' },
  itemCardFlex: { flex: 1 },
  takeIconBtn: { paddingLeft: spacing.sm, paddingVertical: spacing.sm },
  selectedRow: { backgroundColor: colors.accentLight, borderRadius: radius.md, marginHorizontal: 2 },
  // Selection bar
  selectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  selectionCount: { ...typography.body, color: colors.textPrimary, fontWeight: '600', flex: 1 },
  selectionAction: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  selectionActionText: { ...typography.label, color: colors.accent },
  selectionCancelText: { ...typography.label, color: colors.textSecondary },
  // Accordion shared
  accordionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
  },
  accordionTitle: { ...typography.h3, color: colors.textPrimary },
  accordionTitleTaken: { ...typography.h3, color: colors.textSecondary },
  accordionCount: { ...typography.h3, color: colors.textTertiary },
  accordionBody: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
  // Inner places empty
  innerEmpty: { gap: spacing.xs, paddingVertical: spacing.sm },
  innerEmptyText: { ...typography.bodySmall, color: colors.textTertiary, fontStyle: 'italic' },
  innerEmptyAction: { ...typography.label, color: colors.accent },
  // Taken from here rows
  takenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  takenRowContent: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  takenPill: {
    backgroundColor: colors.accentLight,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  takenPillText: { ...typography.caption, color: colors.accent, fontWeight: '600' },
  takenItemName: { ...typography.body, color: colors.textPrimary, flex: 1 },
  returnButton: {
    backgroundColor: colors.accent,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  returnButtonText: { ...typography.label, color: colors.surface, fontWeight: '600' },
});
