import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Pressable,
  TextInput,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NoPhotoPlaceholder } from './NoPhotoPlaceholder';
import { getAncestors } from '../repositories/places';
import { markPlaceUsed } from '../repositories/places';
import type { Place } from '../repositories/places';
import { colors, spacing, radius, typography } from '../theme/tokens';
import { filterPlaces, PLACE_SEARCH_RESULT_CAP } from '../lib/placeSearch';
import { formatFullPlacePath } from '../utils/placeLabel';

export type PlacePickerMode = 'tap-to-confirm' | 'confirm-via-footer';

interface PlacePickerProps {
  places: Place[];
  onSelect: (place: { id: string; name: string }) => void;
  onDismiss: () => void;
  /** Picker title shown in header (default: "Choose a place"). */
  title?: string;
  /** When provided, hides these place ids in default and filtered views. */
  excludePlaceIds?: ReadonlySet<string>;
  /** "tap-to-confirm" (default) selects+exits on row tap. "confirm-via-footer" requires footer tap. */
  mode?: PlacePickerMode;
  /** Footer button label when mode is confirm-via-footer. */
  footerLabel?: string;
  /** When provided, renders a "+ New place" row under the search bar; called with current trimmed query. */
  onCreateNew?: (defaultName?: string) => void;
  /** Default false. When true, search input auto-focuses on mount. */
  autoFocusSearch?: boolean;
  /** Optionally highlight an already-selected place id (used in confirm-via-footer flows). */
  initialSelectedId?: string;
}

export function PlacePicker({
  places,
  onSelect,
  onDismiss,
  title = 'Choose a place',
  excludePlaceIds,
  mode = 'tap-to-confirm',
  footerLabel,
  onCreateNew,
  autoFocusSearch = false,
  initialSelectedId,
}: PlacePickerProps) {
  const [currentLevelId, setCurrentLevelId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [pendingSelectedId, setPendingSelectedId] = useState<string | null>(initialSelectedId ?? null);

  const placesById = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const childCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const place of places) {
      if (excludePlaceIds?.has(place.id)) continue;
      if (place.parentPlaceId) {
        map.set(place.parentPlaceId, (map.get(place.parentPlaceId) ?? 0) + 1);
      }
    }
    return map;
  }, [places, excludePlaceIds]);

  const filtered = useMemo(
    () => filterPlaces(places, query, { exclude: excludePlaceIds, placesById }),
    [places, query, excludePlaceIds, placesById],
  );

  const hasQuery = query.trim().length > 0;

  const visiblePlaces = useMemo(
    () =>
      excludePlaceIds
        ? places.filter((p) => !excludePlaceIds.has(p.id))
        : places,
    [places, excludePlaceIds],
  );

  const favorites = useMemo(
    () => visiblePlaces.filter((p) => p.isFavorite).slice(0, 6),
    [visiblePlaces],
  );

  const recents = useMemo(() => {
    const favIds = new Set(favorites.map((f) => f.id));
    return [...visiblePlaces]
      .filter((p) => p.lastUsedAt && !favIds.has(p.id))
      .sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))
      .slice(0, 8);
  }, [visiblePlaces, favorites]);

  const currentLevelChildren = useMemo(
    () =>
      visiblePlaces.filter((p) => (p.parentPlaceId ?? null) === currentLevelId),
    [visiblePlaces, currentLevelId],
  );

  const ancestors = useMemo(() => {
    if (!currentLevelId) return [];
    return getAncestors(currentLevelId, placesById);
  }, [currentLevelId, placesById]);

  const currentPlace = currentLevelId ? placesById.get(currentLevelId) : undefined;
  const useFooter = mode === 'confirm-via-footer';

  function commit(place: Place) {
    markPlaceUsed(place.id).catch(() => {});
    onSelect({ id: place.id, name: place.name });
  }

  function handleRowTap(place: Place) {
    if (useFooter) {
      setPendingSelectedId(place.id);
      return;
    }
    commit(place);
  }

  function handleFooterPress() {
    if (!pendingSelectedId) return;
    const place = placesById.get(pendingSelectedId);
    if (!place) return;
    commit(place);
  }

  function renderHierarchyRow(place: Place) {
    const hasChildren = (childCount.get(place.id) ?? 0) > 0;
    const isSelected = pendingSelectedId === place.id;
    return (
      <TouchableOpacity
        key={place.id}
        style={[styles.row, isSelected && styles.rowSelected]}
        onPress={() => {
          if (hasChildren) setCurrentLevelId(place.id);
          else handleRowTap(place);
        }}
        onLongPress={hasChildren && useFooter ? () => handleRowTap(place) : undefined}
        activeOpacity={0.75}
      >
        {place.photoUri ? (
          <Image source={{ uri: place.photoUri }} style={styles.rowThumb} />
        ) : (
          <NoPhotoPlaceholder size={40} />
        )}
        <Text style={styles.rowName} numberOfLines={1}>{place.name}</Text>
        {isSelected ? (
          <Ionicons name="checkmark" size={18} color={colors.accent} />
        ) : hasChildren ? (
          <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
        ) : null}
      </TouchableOpacity>
    );
  }

  function renderFilteredRow(place: Place) {
    const isSelected = pendingSelectedId === place.id;
    return (
      <TouchableOpacity
        key={place.id}
        style={[styles.row, isSelected && styles.rowSelected]}
        onPress={() => handleRowTap(place)}
        activeOpacity={0.75}
      >
        {place.photoUri ? (
          <Image source={{ uri: place.photoUri }} style={styles.rowThumb} />
        ) : (
          <NoPhotoPlaceholder size={40} />
        )}
        <Text style={styles.rowName} numberOfLines={1}>
          {formatFullPlacePath(place, placesById, { maxChars: 60 })}
        </Text>
        {isSelected ? (
          <Ionicons name="checkmark" size={18} color={colors.accent} />
        ) : null}
      </TouchableOpacity>
    );
  }

  const trimmedQuery = query.trim();

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onDismiss}>
      <Pressable style={styles.overlay} onPress={onDismiss} />
      <View style={styles.sheet}>
        {/* Header */}
        <View style={styles.header}>
          {!hasQuery && currentLevelId ? (
            <TouchableOpacity
              onPress={() => setCurrentLevelId(currentPlace?.parentPlaceId ?? null)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="chevron-back" size={20} color={colors.accent} />
            </TouchableOpacity>
          ) : null}
          <Text style={styles.headerTitle} numberOfLines={1}>
            {hasQuery ? title : currentPlace ? currentPlace.name : title}
          </Text>
          <TouchableOpacity onPress={onDismiss} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Search */}
        <View style={styles.searchWrap}>
          <View style={styles.searchInputRow}>
            <Ionicons name="search" size={16} color={colors.textTertiary} style={styles.searchIcon} />
            <TextInput
              accessibilityLabel="Search locations"
              placeholder="Search places"
              placeholderTextColor={colors.textTertiary}
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              autoFocus={autoFocusSearch}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {query.length > 0 ? (
              <TouchableOpacity
                onPress={() => setQuery('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* + New place */}
        {onCreateNew ? (
          <TouchableOpacity
            style={styles.newPlaceRow}
            onPress={() => onCreateNew(trimmedQuery || undefined)}
            activeOpacity={0.75}
          >
            <Ionicons name="add" size={18} color={colors.accent} />
            <Text style={styles.newPlaceText}>
              {trimmedQuery ? `+ New place "${trimmedQuery}"` : '+ New place'}
            </Text>
          </TouchableOpacity>
        ) : null}

        {/* Breadcrumbs (only in default browse mode) */}
        {!hasQuery && (ancestors.length > 0 || currentPlace) ? (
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

        {/* List */}
        {hasQuery ? (
          <FlatList
            data={filtered.rows}
            keyExtractor={(p) => p.id}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => renderFilteredRow(item)}
            ListFooterComponent={
              filtered.truncated ? (
                <Text style={styles.truncatedText}>
                  Showing first {PLACE_SEARCH_RESULT_CAP} — refine your search
                </Text>
              ) : null
            }
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>No places found</Text>
                <Text style={styles.emptyHelper}>Try a different name or create a new place.</Text>
              </View>
            }
            contentContainerStyle={styles.listContent}
          />
        ) : (
          <FlatList
            data={currentLevelChildren}
            keyExtractor={(p) => p.id}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <>
                {/* Select current place row (only in tap-to-confirm; in footer mode the user can select via row+footer) */}
                {currentPlace && !useFooter ? (
                  <TouchableOpacity style={styles.selectSelfRow} onPress={() => commit(currentPlace)}>
                    <Text style={styles.selectSelfText}>Select &quot;{currentPlace.name}&quot;</Text>
                    <Text style={styles.selectSelfSub}>Save this place as the selected location</Text>
                  </TouchableOpacity>
                ) : null}
                {currentPlace && useFooter ? (
                  <TouchableOpacity
                    style={[
                      styles.selectSelfRow,
                      pendingSelectedId === currentPlace.id && styles.selectSelfRowSelected,
                    ]}
                    onPress={() => setPendingSelectedId(currentPlace.id)}
                  >
                    <Text style={styles.selectSelfText}>Select &quot;{currentPlace.name}&quot;</Text>
                    {pendingSelectedId === currentPlace.id ? (
                      <Ionicons name="checkmark" size={18} color={colors.accent} />
                    ) : null}
                  </TouchableOpacity>
                ) : null}

                {!currentLevelId && favorites.length > 0 ? (
                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>Favorites</Text>
                    {favorites.map(renderHierarchyRow)}
                  </View>
                ) : null}

                {!currentLevelId && recents.length > 0 ? (
                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>Recent</Text>
                    {recents.map(renderHierarchyRow)}
                  </View>
                ) : null}

                {!currentLevelId && currentLevelChildren.length > 0 ? (
                  <Text style={styles.sectionLabel}>All places</Text>
                ) : null}
              </>
            }
            renderItem={({ item }) => renderHierarchyRow(item)}
            ListEmptyComponent={
              !currentPlace ? (
                <Text style={styles.emptyText}>No places yet.</Text>
              ) : null
            }
            contentContainerStyle={styles.listContent}
          />
        )}

        {useFooter ? (
          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.footerBtn, !pendingSelectedId && styles.footerBtnDisabled]}
              onPress={handleFooterPress}
              disabled={!pendingSelectedId}
              activeOpacity={0.85}
            >
              <Text style={styles.footerBtnLabel}>{footerLabel ?? 'Confirm'}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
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
    maxHeight: '85%',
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
  searchWrap: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  searchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    minHeight: 44,
  },
  searchIcon: {
    opacity: 0.8,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    paddingVertical: spacing.sm,
  },
  newPlaceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm,
  },
  newPlaceText: {
    ...typography.body,
    color: colors.accent,
    fontWeight: '600',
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  selectSelfRowSelected: {
    backgroundColor: colors.accentLight,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  selectSelfText: {
    ...typography.body,
    color: colors.accent,
    fontWeight: '600',
    flex: 1,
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
  rowSelected: {
    backgroundColor: colors.accentLight,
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
  emptyState: {
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs,
  },
  emptyTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  emptyHelper: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  truncatedText: {
    ...typography.caption,
    color: colors.textTertiary,
    textAlign: 'center',
    paddingVertical: spacing.md,
  },
  listContent: {
    paddingBottom: spacing.xxl,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerBtn: {
    backgroundColor: colors.accent,
    minHeight: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerBtnDisabled: {
    opacity: 0.4,
  },
  footerBtnLabel: {
    ...typography.label,
    color: colors.white,
    fontWeight: '600',
    fontSize: 16,
  },
});
