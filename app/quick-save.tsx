import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useDataStore } from '../src/stores/useDataStore';
import { findOrCreateItem } from '../src/repositories/items';
import { createPlacement, deletePlacement } from '../src/repositories/placements';
import { updatePlaceTimestamp } from '../src/repositories/places';
import { normalizeText } from '../src/search/normalize';
import { consumePendingNewPlace } from '../src/stores/pendingPlace';
import { Button } from '../src/ui/Button';
import { PlacePhoto } from '../src/ui/PlacePhoto';
import { Toast } from '../src/ui/Toast';
import { colors, spacing, radius, typography } from '../src/theme/tokens';

export default function QuickSaveScreen() {
  const rawParams = useLocalSearchParams<{ itemId?: string; itemName?: string }>();
  const prefilledItemId = Array.isArray(rawParams.itemId) ? rawParams.itemId[0] : rawParams.itemId;
  const prefilledItemName = Array.isArray(rawParams.itemName)
    ? rawParams.itemName[0]
    : rawParams.itemName;

  const { items, places, refresh } = useDataStore();

  const [itemQuery, setItemQuery] = useState(prefilledItemName ?? '');
  const [selectedItem, setSelectedItem] = useState<{ id: string; name: string } | null>(
    prefilledItemId ? { id: prefilledItemId, name: prefilledItemName ?? '' } : null,
  );
  const [selectedPlace, setSelectedPlace] = useState<{ id: string; name: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const lastPlacementId = useRef<string | null>(null);
  const itemInputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!prefilledItemId) {
      itemInputRef.current?.focus();
    }
  }, [prefilledItemId]);

  // Pick up a newly-created place when returning from the New Place modal
  useFocusEffect(
    useCallback(() => {
      const pending = consumePendingNewPlace();
      if (pending) {
        setSelectedPlace(pending);
      }
    }, []),
  );

  const filteredItems = useMemo(() => {
    if (!itemQuery.trim() || selectedItem) return [];
    const normalized = normalizeText(itemQuery);
    if (normalized.length === 0) return [];
    return items.filter((item) => item.normalizedName.includes(normalized)).slice(0, 8);
  }, [items, itemQuery, selectedItem]);

  const exactMatch = useMemo(() => {
    if (!itemQuery.trim()) return null;
    const normalized = normalizeText(itemQuery);
    return items.find((item) => item.normalizedName === normalized) ?? null;
  }, [items, itemQuery]);

  const showCreateOption = itemQuery.trim().length > 0 && !exactMatch && !selectedItem;

  const recentPlaces = useMemo(
    () => [...places].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 15),
    [places],
  );

  async function handleSelectItem(item: { id: string; name: string }) {
    setSelectedItem(item);
    setItemQuery(item.name);
  }

  async function handleCreateItem() {
    if (!itemQuery.trim()) return;
    const item = await findOrCreateItem(itemQuery.trim());
    setSelectedItem({ id: item.id, name: item.name });
    setItemQuery(item.name);
    await refresh();
  }

  async function handleSave() {
    if (!selectedItem || !selectedPlace) return;
    setSaving(true);
    try {
      const placement = await createPlacement(selectedItem.id, selectedPlace.id);
      await updatePlaceTimestamp(selectedPlace.id);
      lastPlacementId.current = placement.id;
      await refresh();
      setToastMessage(`Saved to ${selectedPlace.name}`);
      setToastVisible(true);
    } finally {
      setSaving(false);
    }
  }

  async function handleUndo() {
    if (!lastPlacementId.current) return;
    setToastVisible(false);
    await deletePlacement(lastPlacementId.current);
    lastPlacementId.current = null;
    await refresh();
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        {/* Item selection */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>What item?</Text>
          <TextInput
            ref={itemInputRef}
            style={styles.input}
            placeholder="Type item name…"
            placeholderTextColor={colors.textTertiary}
            value={itemQuery}
            onChangeText={(text) => {
              setItemQuery(text);
              if (selectedItem && text !== selectedItem.name) setSelectedItem(null);
            }}
            autoCapitalize="words"
            autoCorrect={false}
          />

          {showCreateOption && (
            <TouchableOpacity style={styles.createRow} onPress={handleCreateItem}>
              <Text style={styles.createText}>Create "{itemQuery.trim()}"</Text>
            </TouchableOpacity>
          )}

          {filteredItems.length > 0 && (
            <View style={styles.suggestions}>
              {filteredItems.map((item, idx) => (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.suggestionRow,
                    idx < filteredItems.length - 1 && styles.suggestionBorder,
                  ]}
                  onPress={() => handleSelectItem(item)}
                >
                  <Text style={styles.suggestionText}>{item.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Place selection — only shown once an item is chosen */}
        {selectedItem && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Where?</Text>

            <TouchableOpacity
              style={styles.newPlaceBtn}
              onPress={() => router.push('/new-place')}
            >
              <Text style={styles.newPlaceBtnText}>+ New place</Text>
            </TouchableOpacity>

            {recentPlaces.map((place) => (
              <TouchableOpacity
                key={place.id}
                style={[
                  styles.placeRow,
                  selectedPlace?.id === place.id && styles.placeRowSelected,
                ]}
                onPress={() => setSelectedPlace({ id: place.id, name: place.name })}
              >
                <PlacePhoto uri={place.photoUri} size={44} />
                <View style={styles.placeInfo}>
                  <Text style={styles.placeName}>{place.name}</Text>
                  {place.room ? <Text style={styles.placeRoom}>{place.room}</Text> : null}
                </View>
                {selectedPlace?.id === place.id && (
                  <View style={styles.checkmark}>
                    <Text style={styles.checkmarkText}>✓</Text>
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}

        {selectedItem && (
          <Button
            label="Save location"
            onPress={handleSave}
            disabled={!selectedPlace}
            loading={saving}
          />
        )}
      </ScrollView>

      <Toast
        message={toastMessage}
        visible={toastVisible}
        onUndo={handleUndo}
        onDismiss={() => setToastVisible(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl * 2,
    gap: spacing.lg,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    ...typography.body,
    color: colors.textPrimary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  createRow: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.accentLight,
    borderRadius: radius.sm,
  },
  createText: {
    ...typography.body,
    color: colors.accent,
    fontWeight: '600',
  },
  suggestions: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  suggestionRow: {
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
  },
  suggestionBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  suggestionText: {
    ...typography.body,
    color: colors.textPrimary,
  },
  newPlaceBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.accent,
    borderStyle: 'dashed',
    alignItems: 'center',
  },
  newPlaceBtnText: {
    ...typography.label,
    color: colors.accent,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  placeRowSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentLight,
  },
  placeInfo: {
    flex: 1,
    gap: 2,
  },
  placeName: {
    ...typography.body,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  placeRoom: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  checkmark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkmarkText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '600',
  },
});
