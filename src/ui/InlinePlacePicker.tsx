import React, { useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Place } from '../repositories/places';
import { normalizeText } from '../search/normalize';
import { colors, spacing, radius, typography } from '../theme/tokens';

interface InlinePlacePickerProps {
  places: Place[];
  excludePlaceId?: string;
  query: string;
  onQueryChange: (q: string) => void;
  selectedPlace: { id: string; name: string } | null;
  onSelect: (place: { id: string; name: string }) => void;
  onClear: () => void;
}

const MAX_ROOT_ROWS = 3;
const ROW_HEIGHT = 48;
const MAX_PANEL_ROWS = 7;

function matchesQuery(place: Place, normalizedQuery: string): boolean {
  return normalizeText(place.name).includes(normalizedQuery);
}

export function InlinePlacePicker({
  places,
  excludePlaceId,
  query,
  onQueryChange,
  selectedPlace,
  onSelect,
  onClear,
}: InlinePlacePickerProps) {
  const normalizedQuery = normalizeText(query);
  const showPanel = query.trim().length > 0;

  const { rootSection, allSection } = useMemo(() => {
    if (!showPanel) return { rootSection: [], allSection: [] };

    const eligible = places.filter((p) => p.id !== excludePlaceId);
    const matched = eligible.filter((p) => matchesQuery(p, normalizedQuery));

    const root = matched
      .filter((p) => !p.parentPlaceId)
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, MAX_ROOT_ROWS);

    const rootIds = new Set(root.map((p) => p.id));
    const rest = matched
      .filter((p) => !rootIds.has(p.id))
      .sort((a, b) => a.name.localeCompare(b.name));

    return { rootSection: root, allSection: rest };
  }, [places, excludePlaceId, normalizedQuery, showPanel]);

  const totalRows = rootSection.length + allSection.length;
  const panelHeight = Math.min(totalRows, MAX_PANEL_ROWS) * ROW_HEIGHT;
  const isEmpty = showPanel && totalRows === 0;

  function renderRow(place: Place) {
    const isSelected = selectedPlace?.id === place.id;
    return (
      <TouchableOpacity
        key={place.id}
        style={[styles.row, isSelected && styles.rowSelected]}
        onPress={() => onSelect({ id: place.id, name: place.name })}
        activeOpacity={0.75}
      >
        <Text style={styles.rowText} numberOfLines={1}>{place.name}</Text>
        {isSelected ? (
          <Ionicons name="checkmark" size={16} color={colors.accent} />
        ) : null}
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.container}>
      {selectedPlace ? (
        <View style={styles.selectedBanner}>
          <Ionicons name="location" size={16} color={colors.accent} />
          <Text style={styles.selectedText} numberOfLines={1}>{selectedPlace.name}</Text>
          <TouchableOpacity
            onPress={onClear}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Clear selection"
          >
            <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.searchRow}>
        <Ionicons name="search" size={15} color={colors.textTertiary} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={onQueryChange}
          placeholder="Search places"
          placeholderTextColor={colors.textTertiary}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        {query.length > 0 ? (
          <TouchableOpacity
            onPress={() => onQueryChange('')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="close-circle" size={16} color={colors.textTertiary} />
          </TouchableOpacity>
        ) : null}
      </View>

      {showPanel ? (
        <View style={[styles.panel, isEmpty ? styles.panelEmpty : { height: panelHeight }]}>
          {isEmpty ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No places found</Text>
              <Text style={styles.emptyHelper}>
                Try a different name or keep creating a new place.
              </Text>
            </View>
          ) : (
            <View>
              {rootSection.length > 0 ? (
                <View>
                  <Text style={styles.sectionHeader}>Top-level places</Text>
                  {rootSection.map(renderRow)}
                </View>
              ) : null}
              {allSection.length > 0 ? (
                <View>
                  <Text style={styles.sectionHeader}>All matching places</Text>
                  {allSection.map(renderRow)}
                </View>
              ) : null}
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  selectedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accentLight,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selectedText: {
    ...typography.label,
    color: colors.accent,
    flex: 1,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  searchIcon: {
    opacity: 0.8,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    padding: 0,
  },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  panelEmpty: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  sectionHeader: {
    ...typography.caption,
    color: colors.textTertiary,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ROW_HEIGHT,
    paddingHorizontal: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  rowSelected: {
    backgroundColor: colors.accentLight,
  },
  rowText: {
    ...typography.body,
    color: colors.textPrimary,
    flex: 1,
  },
  emptyState: {
    gap: spacing.xs,
  },
  emptyTitle: {
    ...typography.label,
    color: colors.textPrimary,
  },
  emptyHelper: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
});
