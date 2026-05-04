import React from 'react';
import { View, Text, ScrollView, StyleSheet, Image } from 'react-native';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { useDataStore } from '../../src/stores/useDataStore';
import { Button } from '../../src/ui/Button';
import { IconButton } from '../../src/ui/IconButton';
import { NoPhotoPlaceholder } from '../../src/ui/NoPhotoPlaceholder';
import { EntityCard } from '../../src/ui/EntityCard';
import { EmptyState } from '../../src/ui/EmptyState';
import { colors, spacing, radius, typography } from '../../src/theme/tokens';
import { formatRelativeTime } from '../../src/utils/time';

export default function PlaceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const placeId = Array.isArray(id) ? id[0] : id;

  const { places, searchIndex } = useDataStore();

  const place = places.find((p) => p.id === placeId);
  const parentPlace = place?.parentPlaceId
    ? places.find((p) => p.id === place.parentPlaceId)
    : undefined;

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
            <IconButton
              name="pencil-outline"
              onPress={() => router.push({ pathname: '/edit-place', params: { id: place.id } })}
            />
          ),
        }}
      />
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
            <EmptyState
              title=""
              subtitle="Save an item to this place and it will appear here."
            />
          ) : (
            itemsHere.map((item) => (
              <EntityCard
                key={item.id}
                title={item.name}
                meta={
                  item.latestPlacementAt
                    ? `Saved ${formatRelativeTime(item.latestPlacementAt)}`
                    : undefined
                }
                photoUri={item.currentPlacePhotoUri}
                onPress={() => router.push(`/item/${item.id}`)}
              />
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
  photoSection: {
    alignItems: 'center',
  },
  photo: {
    width: 120,
    height: 120,
    borderRadius: radius.md,
    resizeMode: 'cover',
  },
  metaCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  placeName: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  placeParent: {
    ...typography.body,
    color: colors.textSecondary,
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
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
});
