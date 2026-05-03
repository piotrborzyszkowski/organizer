import React from 'react';
import { TouchableOpacity, View, Text, StyleSheet } from 'react-native';
import { PlacePhoto } from './PlacePhoto';
import { colors, spacing, radius, typography } from '../theme/tokens';
import { formatRelativeTime } from '../utils/time';

interface CardProps {
  itemName: string;
  placeName?: string;
  placeRoom?: string;
  photoUri?: string;
  updatedAt?: number;
  onPress: () => void;
}

export function Card({ itemName, placeName, placeRoom, photoUri, updatedAt, onPress }: CardProps) {
  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.85}>
      <PlacePhoto uri={photoUri} size={52} variant="item" />
      <View style={styles.content}>
        <Text style={styles.itemName} numberOfLines={1}>
          {itemName}
        </Text>
        {placeName ? (
          <Text style={styles.placeName} numberOfLines={1}>
            {placeName}
            {placeRoom ? ` · ${placeRoom}` : ''}
          </Text>
        ) : (
          <Text style={styles.noPlace}>No location saved</Text>
        )}
        {updatedAt ? <Text style={styles.time}>{formatRelativeTime(updatedAt)}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  content: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    ...typography.body,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  placeName: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  noPlace: {
    ...typography.bodySmall,
    color: colors.textTertiary,
    fontStyle: 'italic',
  },
  time: {
    ...typography.caption,
    color: colors.textTertiary,
    marginTop: 2,
  },
});
