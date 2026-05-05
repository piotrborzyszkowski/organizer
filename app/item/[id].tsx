import React from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { useDataStore } from '../../src/stores/useDataStore';
import { Button } from '../../src/ui/Button';
import { IconButton } from '../../src/ui/IconButton';
import { NoPhotoPlaceholder } from '../../src/ui/NoPhotoPlaceholder';
import { colors, spacing, radius, typography } from '../../src/theme/tokens';
import { formatRelativeTime } from '../../src/utils/time';
import { formatPlaceLabel } from '../../src/utils/placeLabel';

export default function ItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const itemId = Array.isArray(id) ? id[0] : id;
  const { items, places, placements } = useDataStore();

  const item = items.find((i) => i.id === itemId);
  const placeMap = new Map(places.map((p) => [p.id, p]));
  const placesById = placeMap;

  const itemPlacements = placements
    .filter((p) => p.itemId === itemId)
    .sort((a, b) => b.savedAt - a.savedAt);

  const currentPlacement = itemPlacements[0];
  const currentPlace = currentPlacement ? placeMap.get(currentPlacement.placeId) : undefined;
  const historyPlacements = itemPlacements.slice(1);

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
          headerRight: () => (
            <IconButton
              name="pencil-outline"
              onPress={() => router.push({ pathname: '/edit-item', params: { id: item.id } })}
            />
          ),
        }}
      />
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Item photo if available */}
        {item.photoUri ? (
          <Image source={{ uri: item.photoUri }} style={styles.itemPhoto} />
        ) : null}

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

        {/* Current location */}
        {currentPlace ? (
          <View style={styles.currentCard}>
            {currentPlace.photoUri ? (
              <Image source={{ uri: currentPlace.photoUri }} style={styles.currentPhoto} />
            ) : (
              <NoPhotoPlaceholder size={100} />
            )}
            <Text style={styles.currentPlaceName}>
              {formatPlaceLabel(currentPlace, placesById)}
            </Text>
            {currentPlace.notes ? (
              <Text style={styles.currentNotes}>{currentPlace.notes}</Text>
            ) : null}
            <Text style={styles.currentTime}>
              Updated {formatRelativeTime(currentPlacement.savedAt)}
            </Text>
          </View>
        ) : (
          <View style={styles.noLocation}>
            <Text style={styles.noLocationText}>No location saved yet</Text>
          </View>
        )}

        <Button
          label="Save new location"
          onPress={() =>
            router.push({
              pathname: '/quick-save',
              params: { itemId: item.id, itemName: item.name },
            })
          }
        />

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
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFoundText: {
    ...typography.body,
    color: colors.textTertiary,
  },
  itemPhoto: {
    width: '100%',
    height: 200,
    borderRadius: radius.md,
    resizeMode: 'cover',
  },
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
  metaNotes: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  currentCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  currentPhoto: {
    width: 100,
    height: 100,
    borderRadius: radius.md,
    resizeMode: 'cover',
  },
  currentPlaceName: {
    ...typography.h2,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  currentRoom: {
    ...typography.body,
    color: colors.textSecondary,
  },
  currentNotes: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  currentTime: {
    ...typography.caption,
    color: colors.textTertiary,
    marginTop: spacing.xs,
  },
  noLocation: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.xl,
    alignItems: 'center',
  },
  noLocationText: {
    ...typography.body,
    color: colors.textTertiary,
    fontStyle: 'italic',
  },
  historySection: {
    gap: spacing.md,
  },
  historyTitle: {
    ...typography.h3,
    color: colors.textSecondary,
  },
  historyRow: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  historyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
    marginTop: 7,
  },
  historyInfo: {
    flex: 1,
    gap: 2,
  },
  historyPlace: {
    ...typography.body,
    color: colors.textPrimary,
  },
  historyRoom: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  historyTime: {
    ...typography.caption,
    color: colors.textTertiary,
  },
});
