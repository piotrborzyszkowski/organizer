import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import type { Place } from '../repositories/places';
import { normalizeText } from '../search/normalize';
import { colors, spacing, radius, typography } from '../theme/tokens';

interface PlaceSuggestionsPanelProps {
  places: Place[];
  query: string;
  excludePlaceId?: string;
  onSelect: (place: { id: string; name: string }) => void;
}

const MAX_ROOT_ROWS = 3;
const PANEL_MAX_HEIGHT = 280;

export function PlaceSuggestionsPanel({
  places,
  query,
  excludePlaceId,
  onSelect,
}: PlaceSuggestionsPanelProps) {
  const normalizedQuery = normalizeText(query);
  const visible = normalizedQuery.length > 0;

  const { rootSection, allSection } = useMemo(() => {
    if (!visible) return { rootSection: [], allSection: [] };

    const matched = places.filter(
      (p) => p.id !== excludePlaceId && normalizeText(p.name).includes(normalizedQuery),
    );

    const root = matched
      .filter((p) => !p.parentPlaceId)
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, MAX_ROOT_ROWS);

    const rootIds = new Set(root.map((p) => p.id));
    const rest = matched
      .filter((p) => !rootIds.has(p.id))
      .sort((a, b) => a.name.localeCompare(b.name));

    return { rootSection: root, allSection: rest };
  }, [places, excludePlaceId, normalizedQuery, visible]);

  if (!visible) return null;

  const totalRows = rootSection.length + allSection.length;
  const isEmpty = totalRows === 0;

  function renderRow(place: Place) {
    return (
      <TouchableOpacity
        key={place.id}
        style={styles.row}
        onPress={() => onSelect({ id: place.id, name: place.name })}
        activeOpacity={0.75}
      >
        <Text style={styles.rowText} numberOfLines={1}>{place.name}</Text>
      </TouchableOpacity>
    );
  }

  if (isEmpty) {
    return (
      <View style={[styles.panel, styles.panelEmpty]}>
        <Text style={styles.emptyTitle}>No places found</Text>
        <Text style={styles.emptyHelper}>
          Try a different name or keep creating a new place.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.panel}>
      <ScrollView style={{ maxHeight: PANEL_MAX_HEIGHT }} keyboardShouldPersistTaps="always">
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
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    marginTop: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  panelEmpty: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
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
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowText: {
    ...typography.body,
    color: colors.textPrimary,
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
