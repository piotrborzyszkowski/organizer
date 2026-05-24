import React, { useState, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system/legacy';
import { router, useLocalSearchParams, Stack, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useDataStore } from '../../src/stores/useDataStore';
import { usePendingNewPlace } from '../../src/stores/usePendingNewPlace';
import { PhotoCard } from '../../src/ui/PhotoCard';
import { PhotoActionSheet } from '../../src/ui/PhotoActionSheet';
import { usePhotoMutation } from '../../src/ui/usePhotoMutation';
import { updateItem } from '../../src/repositories/items';
import { Button } from '../../src/ui/Button';
import { IconButton } from '../../src/ui/IconButton';
import { NoPhotoPlaceholder } from '../../src/ui/NoPhotoPlaceholder';
import { PlacePicker } from '../../src/ui/PlacePicker';
import { Toast } from '../../src/ui/Toast';
import { ConfirmationModal } from '../../src/ui/ChoiceModal';
import { colors, spacing, radius, typography } from '../../src/theme/tokens';
import { formatRelativeTime } from '../../src/utils/time';
import { PlaceHierarchyLabel } from '../../src/ui/PlaceHierarchyLabel';
import {
  take,
  returnToRemembered,
  placeElsewhere,
  deleteMovement,
  getItemMovementState,
  Movement,
} from '../../src/repositories/movements';
import { createPlacement } from '../../src/repositories/placements';
import { markPlaceUsed } from '../../src/repositories/places';
import { deleteItem } from '../../src/repositories/items';
import { setPendingToast } from '../../src/stores/pendingToast';

export default function ItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const itemId = Array.isArray(id) ? id[0] : id;
  const { items, places, placements, refresh } = useDataStore();
  const insets = useSafeAreaInsets();

  const item = items.find((i) => i.id === itemId);
  const placeMap = new Map(places.map((p) => [p.id, p]));
  const placesById = placeMap;

  const itemPlacements = placements
    .filter((p) => p.itemId === itemId)
    .sort((a, b) => b.savedAt - a.savedAt);

  const currentPlacement = itemPlacements[0];
  const currentPlace = currentPlacement ? placeMap.get(currentPlacement.placeId) : undefined;
  const historyPlacements = itemPlacements.slice(1);

  const [movement, setMovement] = useState<Movement | null>(null);
  const [placePickerVisible, setPlacePickerVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [undoMovementId, setUndoMovementId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [photoSheetVisible, setPhotoSheetVisible] = useState(false);
  const [locationError, setLocationError] = useState('');

  const photoMutation = usePhotoMutation({
    entityKind: 'items',
    onPhotoChanged: async (newUri) => {
      if (!item) return;
      const oldUri = item.photoUri;
      await updateItem(item.id, {
        name: item.name,
        photoUri: newUri,
        categoryId: item.categoryId,
        notes: item.notes,
      });
      await refresh();
      if (oldUri && oldUri !== newUri) {
        FileSystem.deleteAsync(oldUri, { idempotent: true }).catch(() => {});
      }
    },
  });

  useFocusEffect(
    useCallback(() => {
      if (itemId) {
        getItemMovementState(itemId).then(setMovement);
      }
    }, [itemId]),
  );

  const isInHand = movement?.state === 'in_hand';
  const takenFromPlace = movement?.takenFromPlaceId
    ? placeMap.get(movement.takenFromPlaceId)
    : undefined;

  async function handleTake() {
    if (!item) return;
    const fromPlaceId = currentPlacement?.placeId ?? null;
    const m = await take(item.id, fromPlaceId);
    setMovement(m);
    await refresh();
    setUndoMovementId(m.id);
    setToastMessage('Item is now in hand.');
    setToastVisible(true);
  }

  async function handleReturn() {
    if (!item) return;
    const result = await returnToRemembered(item.id);
    if (result.resolvedPlaceId) {
      await createPlacement(item.id, result.resolvedPlaceId);
      await markPlaceUsed(result.resolvedPlaceId);
    }
    setMovement({ ...result, state: 'placed' });
    await refresh();
    const targetPlace = result.resolvedPlaceId ? placeMap.get(result.resolvedPlaceId) : undefined;
    const label = targetPlace ? targetPlace.name : 'origin';
    setUndoMovementId(result.id);
    setToastMessage(`Item returned to ${label}.`);
    setToastVisible(true);
  }

  usePendingNewPlace((place) => {
    handlePlaceElsewhere(place);
  });

  async function handlePlaceElsewhere(newPlace: { id: string; name: string }) {
    if (!item) return;
    setPlacePickerVisible(false);
    try {
      const m = await placeElsewhere(item.id, newPlace.id);
      await createPlacement(item.id, newPlace.id);
      await markPlaceUsed(newPlace.id);
      setMovement(m);
      await refresh();
      setLocationError('');
      setUndoMovementId(m.id);
      setToastMessage('Location updated.');
      setToastVisible(true);
    } catch {
      setLocationError("Couldn't update location. Try again.");
    }
  }

  async function handleUndo() {
    if (!undoMovementId) return;
    await deleteMovement(undoMovementId);
    setUndoMovementId(null);
    await refresh();
    const refreshed = await getItemMovementState(itemId);
    setMovement(refreshed);
    setToastVisible(false);
  }

  async function handleConfirmDeleteItem() {
    if (!item) return;
    setDeleteConfirm(false);
    const { photoUri } = await deleteItem(item.id);
    if (photoUri) {
      try {
        await FileSystem.deleteAsync(photoUri, { idempotent: true });
      } catch {}
    }
    setPendingToast('Item deleted');
    await refresh();
    router.back();
  }

  if (!item) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFoundText}>Item not found</Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: item.name,
          headerRight: () =>
            isInHand ? null : (
              <View style={styles.headerRight}>
                <IconButton
                  name="pencil-outline"
                  onPress={() => router.push({ pathname: '/edit-item', params: { id: item.id } })}
                />
                <IconButton
                  name="trash-outline"
                  color={colors.textTertiary}
                  onPress={() => setDeleteConfirm(true)}
                />
              </View>
            ),
        }}
      />
      <View style={styles.root}>
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
          {/* Photo — read-only (tap to preview) when in-hand; editable PhotoCard otherwise */}
          {isInHand ? (
            item.photoUri ? (
              <TouchableOpacity
                onPress={() => router.push({ pathname: '/photo-viewer', params: { uri: item.photoUri! } })}
                activeOpacity={0.9}
                accessibilityLabel="Open photo preview"
                accessibilityRole="imagebutton"
              >
                <Image source={{ uri: item.photoUri }} style={styles.itemPhoto} />
              </TouchableOpacity>
            ) : null
          ) : (
            <PhotoCard
              photoUri={item.photoUri}
              busy={photoMutation.busy}
              onEditPress={() => setPhotoSheetVisible(true)}
              photoSize={200}
            />
          )}

          {/* Category / notes */}
          {item.category || item.notes ? (
            <View style={styles.metaCard}>
              {item.category ? (
                <Text style={styles.metaCategory}>{item.category}</Text>
              ) : null}
              {item.notes ? (
                <Text style={styles.metaNotes}>{item.notes}</Text>
              ) : null}
            </View>
          ) : null}

          {/* In-hand: single editable Location field. Otherwise: current place card. */}
          {isInHand ? (
            <View style={styles.locationField}>
              <Text style={styles.locationLabel}>Location</Text>
              <TouchableOpacity
                style={styles.locationSelector}
                onPress={() => setPlacePickerVisible(true)}
                activeOpacity={0.7}
                accessibilityLabel="Set location"
                accessibilityRole="button"
              >
                <Text style={styles.locationPlaceholder}>Select a location</Text>
              </TouchableOpacity>
              {locationError ? (
                <Text style={styles.locationError}>{locationError}</Text>
              ) : null}
            </View>
          ) : currentPlace ? (
            <TouchableOpacity
              style={styles.currentCard}
              onPress={() => router.push(`/place/${currentPlace.id}`)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Place, ${currentPlace.name}`}
            >
              <View style={styles.currentCardHeader}>
                <Text style={styles.currentLabel}>Place</Text>
                <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} />
              </View>
              {currentPlace.photoUri ? (
                <Image source={{ uri: currentPlace.photoUri }} style={styles.currentPhoto} />
              ) : (
                <NoPhotoPlaceholder size={100} />
              )}
              <PlaceHierarchyLabel
                place={currentPlace}
                placesById={placesById}
                primaryStyle={styles.currentPlaceName}
              />
              {currentPlace.notes ? (
                <Text style={styles.currentNotes}>{currentPlace.notes}</Text>
              ) : null}
              <Text style={styles.currentTime}>
                Updated {formatRelativeTime(currentPlacement.savedAt)}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.noPlaceRow}>
              <Text style={styles.currentLabel}>Place</Text>
              <Text style={styles.noPlaceValue}>No place assigned</Text>
            </View>
          )}

          {/* Actions */}
          {isInHand ? null : (
            <View style={styles.actionsColumn}>
              <Button label="Set location" onPress={() => setPlacePickerVisible(true)} />
              <Button label="Take into hand" variant="secondary" onPress={handleTake} />
            </View>
          )}

          {/* History */}
          {historyPlacements.length > 0 && (
            <View style={styles.historySection}>
              <Text style={styles.historyTitle}>History</Text>
              {historyPlacements.map((placement) => {
                const place = placeMap.get(placement.placeId);
                return (
                  <TouchableOpacity
                    key={placement.id}
                    style={styles.historyRow}
                    onPress={() => place && router.push(`/place/${place.id}`)}
                    activeOpacity={place ? 0.7 : 1}
                  >
                    <View style={styles.historyDot} />
                    <View style={styles.historyInfo}>
                      <Text style={styles.historyPlace}>{place?.name ?? 'Unknown place'}</Text>
                      {place?.room ? <Text style={styles.historyRoom}>{place.room}</Text> : null}
                      <Text style={styles.historyTime}>{formatRelativeTime(placement.savedAt)}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </ScrollView>

        {/* Sticky in-hand footer — only "Return to source" remains; the Location field handles "set location". */}
        {isInHand && takenFromPlace ? (
          <View style={[styles.inHandFooter, { paddingBottom: 16 + insets.bottom }]}>
            <Button
              label={`Return to ${takenFromPlace.name}`}
              variant="secondary"
              onPress={handleReturn}
            />
          </View>
        ) : null}
      </View>

      {placePickerVisible ? (
        <PlacePicker
          places={places}
          onSelect={handlePlaceElsewhere}
          onDismiss={() => setPlacePickerVisible(false)}
          allowCreate
          autoFocusSearch
        />
      ) : null}

      <PhotoActionSheet
        visible={photoSheetVisible}
        hasPhoto={!!item.photoUri}
        onTakePhoto={photoMutation.takePhoto}
        onChooseFromDevice={photoMutation.chooseFromDevice}
        onRemovePhoto={photoMutation.removePhoto}
        onDismiss={() => setPhotoSheetVisible(false)}
      />

      <Toast
        message={toastMessage}
        visible={toastVisible}
        onDismiss={() => { setToastVisible(false); setUndoMovementId(null); }}
        onUndo={undoMovementId ? handleUndo : undefined}
      />

      <ConfirmationModal
        visible={deleteConfirm}
        title="Delete item?"
        body="This will permanently remove this item from the organizer."
        primaryLabel="Delete item"
        primaryVariant="destructive"
        onPrimary={handleConfirmDeleteItem}
        onSecondary={() => setDeleteConfirm(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFoundText: { ...typography.body, color: colors.textTertiary },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  itemPhoto: { width: '100%', height: 200, borderRadius: radius.md, resizeMode: 'cover' },
  metaCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  metaCategory: {
    ...typography.label,
    color: colors.accent,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  metaNotes: { ...typography.bodySmall, color: colors.textSecondary },
  locationField: {
    gap: spacing.xs,
  },
  locationLabel: {
    ...typography.label,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  locationSelector: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  locationPlaceholder: {
    ...typography.body,
    color: colors.textTertiary,
  },
  locationError: {
    ...typography.caption,
    color: colors.destructive,
  },
  inHandFooter: {
    paddingHorizontal: spacing.md,
    paddingTop: 12,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 12,
  },
  currentCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
  },
  currentCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    minHeight: 24,
  },
  currentLabel: {
    ...typography.label,
    color: colors.textSecondary,
  },
  noPlaceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 44,
  },
  noPlaceValue: {
    ...typography.body,
    color: colors.textTertiary,
  },
  actionsColumn: {
    gap: spacing.sm,
  },
  currentPhoto: { width: 100, height: 100, borderRadius: radius.md, resizeMode: 'cover' },
  currentPlaceName: { ...typography.h2, color: colors.textPrimary, textAlign: 'center' },
  currentNotes: { ...typography.bodySmall, color: colors.textSecondary, textAlign: 'center' },
  currentTime: { ...typography.caption, color: colors.textTertiary, marginTop: spacing.xs },
  historySection: { gap: spacing.md },
  historyTitle: { ...typography.h3, color: colors.textSecondary },
  historyRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  historyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
    marginTop: 7,
  },
  historyInfo: { flex: 1, gap: 2 },
  historyPlace: { ...typography.body, color: colors.textPrimary },
  historyRoom: { ...typography.bodySmall, color: colors.textSecondary },
  historyTime: { ...typography.caption, color: colors.textTertiary },
});
