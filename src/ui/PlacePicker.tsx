import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NoPhotoPlaceholder } from './NoPhotoPlaceholder';
import { getAncestors } from '../repositories/places';
import { markPlaceUsed } from '../repositories/places';
import type { Place } from '../repositories/places';
import { colors, spacing, radius, typography } from '../theme/tokens';
import { Image } from 'react-native';

interface PlacePickerProps {
  places: Place[];
  onSelect: (place: { id: string; name: string }) => void;
  onDismiss: () => void;
}

export function PlacePicker({ places, onSelect, onDismiss }: PlacePickerProps) {
  const [currentLevelId, setCurrentLevelId] = useState<string | null>(null);

  const placesById = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const childCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const place of places) {
      if (place.parentPlaceId) {
        map.set(place.parentPlaceId, (map.get(place.parentPlaceId) ?? 0) + 1);
      }
    }
    return map;
  }, [places]);

  const favorites = useMemo(
    () => places.filter((p) => p.isFavorite).slice(0, 6),
    [places],
  );

  const recents = useMemo(() => {
    const favIds = new Set(favorites.map((f) => f.id));
    return [...places]
      .filter((p) => p.lastUsedAt && !favIds.has(p.id))
      .sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))
      .slice(0, 8);
  }, [places, favorites]);

  const currentLevelChildren = useMemo(
    () => places.filter((p) => (p.parentPlaceId ?? null) === currentLevelId),
    [places, currentLevelId],
  );

  const ancestors = useMemo(() => {
    if (!currentLevelId) return [];
    return getAncestors(currentLevelId, placesById);
  }, [currentLevelId, placesById]);

  const currentPlace = currentLevelId ? placesById.get(currentLevelId) : undefined;

  function handleSelect(place: Place) {
    markPlaceUsed(place.id).catch(() => {});
    onSelect({ id: place.id, name: place.name });
  }

  function renderRow(place: Place) {
    const hasChildren = (childCount.get(place.id) ?? 0) > 0;
    return (
      <TouchableOpacity
        key={place.id}
        style={styles.row}
        onPress={() => (hasChildren ? setCurrentLevelId(place.id) : handleSelect(place))}
        activeOpacity={0.75}
      >
        {place.photoUri ? (
          <Image source={{ uri: place.photoUri }} style={styles.rowThumb} />
        ) : (
          <NoPhotoPlaceholder size={40} />
        )}
        <Text style={styles.rowName} numberOfLines={1}>{place.name}</Text>
        {hasChildren ? (
          <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
        ) : null}
      </TouchableOpacity>
    );
  }

  return (
    <Modal visible transparent animationType="slide">
      <Pressable style={styles.overlay} onPress={onDismiss} />
      <View style={styles.sheet}>
        {/* Header */}
        <View style={styles.header}>
          {currentLevelId ? (
            <TouchableOpacity onPress={() => setCurrentLevelId(currentPlace?.parentPlaceId ?? null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="chevron-back" size={20} color={colors.accent} />
            </TouchableOpacity>
          ) : null}
          <Text style={styles.headerTitle} numberOfLines={1}>
            {currentPlace ? currentPlace.name : 'Choose a place'}
          </Text>
          <TouchableOpacity onPress={onDismiss} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Breadcrumbs */}
        {ancestors.length > 0 || currentPlace ? (
          <View style={styles.breadcrumbs}>
            <TouchableOpacity onPress={() => setCurrentLevelId(null)}>
              <Text style={styles.breadcrumb}>Places</Text>
            </TouchableOpacity>
            {ancestors.map((a) => (
              <React.Fragment key={a.id}>
                <Text style={styles.breadcrumbSep}>/</Text>
                <TouchableOpacity onPress={() => setCurrentLevelId(a.id)}>
                  <Text style={styles.breadcrumb}>{a.name}</Text>
                </TouchableOpacity>
              </React.Fragment>
            ))}
            {currentPlace ? (
              <>
                <Text style={styles.breadcrumbSep}>/</Text>
                <Text style={[styles.breadcrumb, styles.breadcrumbCurrent]}>{currentPlace.name}</Text>
              </>
            ) : null}
          </View>
        ) : null}

        <FlatList
          data={currentLevelChildren}
          keyExtractor={(p) => p.id}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <>
              {/* Select current place row */}
              {currentPlace ? (
                <TouchableOpacity style={styles.selectSelfRow} onPress={() => handleSelect(currentPlace)}>
                  <Text style={styles.selectSelfText}>Select "{currentPlace.name}"</Text>
                  <Text style={styles.selectSelfSub}>Save this place as the selected location</Text>
                </TouchableOpacity>
              ) : null}

              {/* Favorites — root only */}
              {!currentLevelId && favorites.length > 0 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionLabel}>Favorites</Text>
                  {favorites.map(renderRow)}
                </View>
              ) : null}

              {/* Recents — root only */}
              {!currentLevelId && recents.length > 0 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionLabel}>Recent</Text>
                  {recents.map(renderRow)}
                </View>
              ) : null}

              {/* Hierarchy header */}
              {!currentLevelId && currentLevelChildren.length > 0 ? (
                <Text style={styles.sectionLabel}>All places</Text>
              ) : null}
            </>
          }
          renderItem={({ item }) => renderRow(item)}
          ListEmptyComponent={
            !currentPlace ? (
              <Text style={styles.emptyText}>No places yet.</Text>
            ) : null
          }
          contentContainerStyle={styles.listContent}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    maxHeight: '75%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  headerTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    flex: 1,
  },
  breadcrumbs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    gap: 4,
  },
  breadcrumb: {
    ...typography.caption,
    color: colors.accent,
  },
  breadcrumbCurrent: {
    color: colors.textSecondary,
  },
  breadcrumbSep: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  section: {
    gap: 0,
    marginBottom: spacing.sm,
  },
  sectionLabel: {
    ...typography.label,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  selectSelfRow: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.accentLight,
    gap: 2,
  },
  selectSelfText: {
    ...typography.body,
    color: colors.accent,
    fontWeight: '600',
  },
  selectSelfSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowThumb: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    resizeMode: 'cover',
  },
  rowName: {
    ...typography.body,
    color: colors.textPrimary,
    flex: 1,
  },
  emptyText: {
    ...typography.body,
    color: colors.textTertiary,
    textAlign: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  listContent: {
    paddingBottom: spacing.xxl,
  },
});
