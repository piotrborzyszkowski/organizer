import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { useDataStore } from '../../src/stores/useDataStore';
import { Button } from '../../src/ui/Button';
import { PlacePhoto } from '../../src/ui/PlacePhoto';
import { colors, spacing, radius, typography } from '../../src/theme/tokens';
import { formatRelativeTime } from '../../src/utils/time';

export default function ItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const itemId = Array.isArray(id) ? id[0] : id;
  const { items, places, placements } = useDataStore();

  const item = items.find((i) => i.id === itemId);
  const placeMap = new Map(places.map((p) => [p.id, p]));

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
      <Stack.Screen options={{ title: item.name }} />
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Current location */}
        {currentPlace ? (
          <View style={styles.currentCard}>
            <PlacePhoto uri={currentPlace.photoUri} size={120} />
            <Text style={styles.currentPlaceName}>{currentPlace.name}</Text>
            {currentPlace.room ? (
              <Text style={styles.currentRoom}>{currentPlace.room}</Text>
            ) : null}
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
                <View key={placement.id} style={styles.historyRow}>
                  <View style={styles.historyDot} />
                  <View style={styles.historyInfo}>
                    <Text style={styles.historyPlace}>{place?.name ?? 'Unknown place'}</Text>
                    {place?.room ? <Text style={styles.historyRoom}>{place.room}</Text> : null}
                    <Text style={styles.historyTime}>{formatRelativeTime(placement.savedAt)}</Text>
                  </View>
                </View>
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
  currentCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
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
    borderRadius: radius.lg,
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
