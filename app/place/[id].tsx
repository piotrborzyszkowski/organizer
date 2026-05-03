import React from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useDataStore } from '../../src/stores/useDataStore';
import { Button } from '../../src/ui/Button';
import { colors, spacing, radius, typography } from '../../src/theme/tokens';
import { formatRelativeTime } from '../../src/utils/time';

export default function PlaceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const placeId = Array.isArray(id) ? id[0] : id;

  const { places, searchIndex, placements } = useDataStore();

  const place = places.find((p) => p.id === placeId);

  // Items whose latest placement is this place, ordered by savedAt desc
  const itemsHere = React.useMemo(() => {
    return searchIndex
      .filter((item) => item.currentPlaceId === placeId)
      .sort((a, b) => (b.latestPlacementAt ?? 0) - (a.latestPlacementAt ?? 0));
  }, [searchIndex, placeId]);

  if (!place) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFoundText}>Place not found</Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: place.name,
          headerRight: () => (
            <TouchableOpacity
              onPress={() => router.push({ pathname: '/edit-place', params: { id: place.id } })}
              style={styles.headerBtn}
            >
              <Ionicons name="pencil-outline" size={20} color={colors.accent} />
            </TouchableOpacity>
          ),
        }}
      />
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Place header */}
        {place.photoUri ? (
          <Image source={{ uri: place.photoUri }} style={styles.photo} />
        ) : null}

        <View style={styles.placeHeader}>
          <Text style={styles.placeName}>{place.name}</Text>
          {place.room ? <Text style={styles.placeRoom}>{place.room}</Text> : null}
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

        {/* Items currently here */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {itemsHere.length === 0
              ? 'Nothing here yet'
              : itemsHere.length === 1
                ? '1 item here'
                : `${itemsHere.length} items here`}
          </Text>

          {itemsHere.length === 0 ? (
            <Text style={styles.emptyText}>
              Save an item to this place and it will appear here.
            </Text>
          ) : (
            itemsHere.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.itemRow}
                onPress={() => router.push(`/item/${item.id}`)}
                activeOpacity={0.85}
              >
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  {item.latestPlacementAt ? (
                    <Text style={styles.itemTime}>
                      Saved {formatRelativeTime(item.latestPlacementAt)}
                    </Text>
                  ) : null}
                </View>
                <Text style={styles.chevron}>›</Text>
              </TouchableOpacity>
            ))
          )}
        </View>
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
  photo: {
    width: '100%',
    height: 220,
    resizeMode: 'cover',
  },
  placeHeader: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
  },
  placeName: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  placeRoom: {
    ...typography.body,
    color: colors.textSecondary,
  },
  placeNotes: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  section: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  emptyText: {
    ...typography.bodySmall,
    color: colors.textTertiary,
    fontStyle: 'italic',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  itemInfo: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    ...typography.body,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  itemTime: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  headerBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  chevron: {
    ...typography.h3,
    color: colors.border,
    lineHeight: 22,
  },
});
