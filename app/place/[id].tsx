import React, { useState, useMemo, useCallback } from 'react';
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
import { togglePlaceFavorite, markPlaceUsed } from '../../src/repositories/places';
import { createPlacement } from '../../src/repositories/placements';
import {
  take,
  takeMany,
  returnToRemembered,
  getInHandFromPlace,
  deleteMovement,
  Movement,
} from '../../src/repositories/movements';
import { Button } from '../../src/ui/Button';
import { IconButton } from '../../src/ui/IconButton';
import { NoPhotoPlaceholder } from '../../src/ui/NoPhotoPlaceholder';
import { EntityCard } from '../../src/ui/EntityCard';
import { EmptyState } from '../../src/ui/EmptyState';
import { Toast } from '../../src/ui/Toast';
import { DeletePlaceFlow } from '../../src/ui/DeletePlaceFlow';
import { setPendingToast, consumePendingToast } from '../../src/stores/pendingToast';
import { colors, spacing, radius, typography } from '../../src/theme/tokens';
import { formatRelativeTime } from '../../src/utils/time';
import { formatPlaceLabel } from '../../src/utils/placeLabel';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export default function PlaceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const placeId = Array.isArray(id) ? id[0] : id;

  const { places, searchIndex, items, placements, refresh, inHandMap } = useDataStore();

  const place = places.find((p) => p.id === placeId);
  const placesById = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);
  const parentPlace = place?.parentPlaceId
    ? places.find((p) => p.id === place.parentPlaceId)
    : undefined;

  const innerPlaces = useMemo(
    () => places.filter((p) => p.parentPlaceId === placeId),
    [places, placeId],
  );

  const itemsHere = useMemo(() => {
    return searchIndex
      .filter((item) => item.currentPlaceId === placeId && !inHandMap.has(item.id))
      .sort((a, b) => (b.latestPlacementAt ?? 0) - (a.latestPlacementAt ?? 0));
  }, [searchIndex, placeId, inHandMap]);

  const [takenMovements, setTakenMovements] = useState<Movement[]>([]);
  const [innerOpen, setInnerOpen] = useState(false);
  const [takenOpen, setTakenOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [undoMovementIds, setUndoMovementIds] = useState<string[]>([]);
  const [deleteFlowPlaceId, setDeleteFlowPlaceId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      loadTaken();
      const pending = consumePendingToast();
      if (pending) {
        setToastMessage(pending);
        setToastVisible(true);
      }
    }, [placeId]),
  );

  async function loadTaken() {
    const movements = await getInHandFromPlace(placeId);
    setTakenMovements(movements);
  }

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
    await loadTaken();
    setUndoMovementIds([movement.id]);
    setToastMessage(`In hand · ${itemName}`);
    setToastVisible(true);
  }

  async function handleTakeSelected() {
    const ids = Array.from(selectedIds);
    const payload = ids.map((itemId) => ({ itemId, fromPlaceId: placeId }));
    const movements = await takeMany(payload);
    setSelectedIds(new Set());
    await refresh();
    await loadTaken();
    setUndoMovementIds(movements.map((m) => m.id));
    setToastMessage(`${ids.length} item${ids.length > 1 ? 's' : ''} in hand`);
    setToastVisible(true);
  }

  async function handleUndoTake() {
    for (const mid of undoMovementIds) {
      await deleteMovement(mid);
    }
    setUndoMovementIds([]);
    await refresh();
    await loadTaken();
    setToastVisible(false);
  }

  async function handleReturnFromHere(movement: Movement, itemName: string) {
    const result = await returnToRemembered(movement.itemId);
    if (result.resolvedPlaceId) {
      await createPlacement(movement.itemId, result.resolvedPlaceId);
      await markPlaceUsed(result.resolvedPlaceId);
    }
    await refresh();
    await loadTaken();
    const targetPlace = result.resolvedPlaceId ? placesById.get(result.resolvedPlaceId) : undefined;
    const label = targetPlace ? formatPlaceLabel(targetPlace, placesById) : 'its place';
    setUndoMovementIds([result.id]);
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

  const takenItems = takenMovements
    .map((m) => items.find((i) => i.id === m.itemId))
    .filter(Boolean);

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
        {/* Place photo */}
        <View style={styles.photoSection}>
          {place.photoUri ? (
            <Image source={{ uri: place.photoUri }} style={styles.photo} />
          ) : (
            <NoPhotoPlaceholder size={120} />
          )}
        </View>

        {/* Place meta */}
        <View style={styles.metaCard}>
          <Text style={styles.placeName}>{place.name}</Text>
          {parentPlace ? (
            <Text style={styles.placeParent}>in {parentPlace.name}</Text>
          ) : place.room ? (
            <Text style={styles.placeRoom}>{place.room}</Text>
          ) : null}
          {place.notes ? <Text style={styles.placeNotes}>{place.notes}</Text> : null}
        </View>

        <Button
          label="Save item here"
          onPress={() =>
            router.push({
              pathname: '/quick-save',
              params: { placeId: place.id, placeName: place.name },
            })
          }
        />

        <Button
          label="Add inner place"
          variant="secondary"
          onPress={() =>
            router.push({
              pathname: '/new-place',
              params: { parentId: place.id, parentName: place.name },
            })
          }
        />

        {/* Taken from here section — only if any items were taken */}
        {takenItems.length > 0 ? (
          <View style={styles.accordionCard}>
            <TouchableOpacity style={styles.accordionHeader} onPress={toggleTaken} activeOpacity={0.7}>
              <Text style={styles.accordionTitleTaken}>
                Taken from here{' '}
                <Text style={styles.accordionCount}>· {takenItems.length}</Text>
              </Text>
              <Ionicons
                name={takenOpen ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={colors.textSecondary}
              />
            </TouchableOpacity>
            {takenOpen ? (
              <View style={styles.accordionBody}>
                {takenMovements.map((movement) => {
                  const takenItem = items.find((i) => i.id === movement.itemId);
                  if (!takenItem) return null;
                  return (
                    <View key={movement.id} style={styles.takenRow}>
                      <TouchableOpacity
                        style={styles.takenRowContent}
                        onPress={() => router.push(`/item/${takenItem.id}`)}
                        activeOpacity={0.7}
                      >
                        <View style={styles.takenPill}>
                          <Text style={styles.takenPillText}>In hand</Text>
                        </View>
                        <Text style={styles.takenItemName}>{takenItem.name}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.returnButton}
                        onPress={() => handleReturnFromHere(movement, takenItem.name)}
                      >
                        <Text style={styles.returnButtonText}>Return</Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Items section */}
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
              subtitle="Save an item to this place and it will appear here."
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
                  <TouchableOpacity
                    onPress={() =>
                      router.push({
                        pathname: '/new-place',
                        params: { parentId: place.id, parentName: place.name },
                      })
                    }
                  >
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
        onDismiss={() => { setToastVisible(false); setUndoMovementIds([]); }}
        onUndo={undoMovementIds.length > 0 ? handleUndoTake : undefined}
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
  placeParent: { ...typography.body, color: colors.textSecondary },
  placeRoom: { ...typography.body, color: colors.textSecondary },
  placeNotes: { ...typography.bodySmall, color: colors.textSecondary, marginTop: spacing.xs },
  section: { gap: spacing.sm },
  sectionTitle: { ...typography.h3, color: colors.textPrimary },
  // Item rows with take button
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
