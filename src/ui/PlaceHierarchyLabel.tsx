import React from 'react';
import { View, Text, StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { formatPlaceHierarchy } from '../utils/placeLabel';
import { colors, typography } from '../theme/tokens';

type PlaceLike = { id: string; name: string; parentPlaceId?: string };

interface PlaceHierarchyLabelProps {
  place: PlaceLike | undefined;
  placesById: Map<string, PlaceLike>;
  /** When true, only renders the primary (place name) line. */
  dense?: boolean;
  primaryStyle?: StyleProp<TextStyle>;
  secondaryStyle?: StyleProp<TextStyle>;
}

/**
 * Canonical place-hierarchy display: place name as primary, ancestor chain
 * "Inside X · Inside Y" as secondary (max 2 lines, tail-ellipsis). Omits the
 * secondary line entirely when the place has no parent.
 */
export function PlaceHierarchyLabel({
  place,
  placesById,
  dense = false,
  primaryStyle,
  secondaryStyle,
}: PlaceHierarchyLabelProps) {
  const { primary, secondary } = formatPlaceHierarchy(place, placesById);

  return (
    <View style={styles.container}>
      <Text style={[styles.primary, primaryStyle]} numberOfLines={1}>
        {primary}
      </Text>
      {!dense && secondary ? (
        <Text style={[styles.secondary, secondaryStyle]} numberOfLines={2}>
          {secondary}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  primary: {
    ...typography.body,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  secondary: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
});
