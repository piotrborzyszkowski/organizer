import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TextInput,
  Image,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { NoPhotoPlaceholder } from './NoPhotoPlaceholder';
import { markPlaceUsed } from '../repositories/places';
import type { Place } from '../repositories/places';
import { normalizeText } from '../search/normalize';
import { colors, spacing, radius, typography } from '../theme/tokens';
import { filterPlaces, PLACE_SEARCH_RESULT_CAP } from '../lib/placeSearch';
import { PlaceHierarchyLabel } from './PlaceHierarchyLabel';

export type PlacePickerMode = 'tap-to-confirm' | 'confirm-via-footer';

interface PlacePickerProps {
  places: Place[];
  onSelect: (place: { id: string; name: string }) => void;
  onDismiss: () => void;
  /** Picker title shown in header (default: "Choose a place"). */
  title?: string;
  /** When provided, hides these place ids from the list. */
  excludePlaceIds?: ReadonlySet<string>;
  /** "tap-to-confirm" (default) selects+exits on row tap. "confirm-via-footer" requires footer tap. */
  mode?: PlacePickerMode;
  /** Footer button label when mode is confirm-via-footer. */
  footerLabel?: string;
  /** When true, the inline "Create place {query}" row is shown if no exact normalized match exists. */
  allowCreate?: boolean;
  /** Parent place context to forward to the create flow when allowCreate is true. */
  createParentContext?: { id: string; name: string };
  /** Default false. When true, search input auto-focuses on mount. */
  autoFocusSearch?: boolean;
  /** Optionally highlight an already-selected place id (used in confirm-via-footer flows). */
  initialSelectedId?: string;
}

/**
 * Top-anchored search/select for places. Search field sits directly below the
 * header in the safe area; results scroll beneath it; keyboard never covers
 * the input. When `allowCreate` is set and the typed query has no exact
 * normalized match, a "Create place {query}" row is pinned above results.
 */
export function PlacePicker({
  places,
  onSelect,
  onDismiss,
  title = 'Choose a place',
  excludePlaceIds,
  mode = 'tap-to-confirm',
  footerLabel,
  allowCreate = false,
  createParentContext,
  autoFocusSearch = false,
  initialSelectedId,
}: PlacePickerProps) {
  const [query, setQuery] = useState('');
  const [pendingSelectedId, setPendingSelectedId] = useState<string | null>(initialSelectedId ?? null);

  const placesById = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const filtered = useMemo(
    () => filterPlaces(places, query, { exclude: excludePlaceIds, placesById }),
    [places, query, excludePlaceIds, placesById],
  );

  const useFooter = mode === 'confirm-via-footer';
  const trimmedQuery = query.trim();

  const hasExactMatch = useMemo(() => {
    if (!trimmedQuery) return false;
    const n = normalizeText(trimmedQuery);
    return places.some((p) => normalizeText(p.name) === n);
  }, [trimmedQuery, places]);

  const showCreateRow = allowCreate && trimmedQuery.length > 0 && !hasExactMatch;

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

  function handleCreatePress() {
    const params: Record<string, string> = {
      defaultName: trimmedQuery,
      signalCreate: '1',
    };
    if (createParentContext) {
      params.parentId = createParentContext.id;
      params.parentName = createParentContext.name;
    }
    onDismiss();
    router.push({ pathname: '/new-place', params });
  }

  function renderRow(place: Place) {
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
        <PlaceHierarchyLabel place={place} placesById={placesById} />
        {isSelected ? (
          <Ionicons name="checkmark" size={18} color={colors.accent} />
        ) : null}
      </TouchableOpacity>
    );
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onDismiss} presentationStyle="fullScreen">
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
            <TouchableOpacity
              onPress={onDismiss}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Sticky search field */}
          <View style={styles.searchWrap}>
            <View style={styles.searchInputRow}>
              <Ionicons name="search" size={16} color={colors.textTertiary} style={styles.searchIcon} />
              <TextInput
                accessibilityLabel="Search places"
                placeholder="Type a place name"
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

          {/* Results list (scrolls beneath sticky search field) */}
          <FlatList
            style={styles.flex}
            data={filtered.rows}
            keyExtractor={(p) => p.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            renderItem={({ item }) => renderRow(item)}
            ListHeaderComponent={
              showCreateRow ? (
                <TouchableOpacity
                  style={styles.createRow}
                  onPress={handleCreatePress}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={`Create place ${trimmedQuery}`}
                >
                  <Ionicons name="add" size={18} color={colors.accent} />
                  <Text style={styles.createText}>
                    Create place &ldquo;{trimmedQuery}&rdquo;
                  </Text>
                </TouchableOpacity>
              ) : null
            }
            ListFooterComponent={
              filtered.truncated ? (
                <Text style={styles.truncatedText}>
                  Showing first {PLACE_SEARCH_RESULT_CAP} — refine your search
                </Text>
              ) : null
            }
            ListEmptyComponent={
              showCreateRow ? null : (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyTitle}>
                    {trimmedQuery ? 'No places found.' : 'No places yet'}
                  </Text>
                  <Text style={styles.emptyHelper}>
                    {trimmedQuery
                      ? 'Create a new place or refine your search.'
                      : 'Create a place to get started.'}
                  </Text>
                </View>
              )
            }
            contentContainerStyle={styles.listContent}
          />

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
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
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
    backgroundColor: colors.background,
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
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    minHeight: 52,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  createText: {
    ...typography.body,
    color: colors.accent,
    fontWeight: '600',
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    minHeight: 56,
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
    minHeight: 52,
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
