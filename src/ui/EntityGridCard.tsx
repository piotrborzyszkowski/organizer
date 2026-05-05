import React from 'react';
import { TouchableOpacity, View, Text, Image, StyleSheet, useWindowDimensions } from 'react-native';
import { NoPhotoPlaceholder } from './NoPhotoPlaceholder';
import { colors, spacing, radius, typography } from '../theme/tokens';

interface EntityGridCardProps {
  title: string;
  subtitle?: string;
  photoUri?: string;
  onPress: () => void;
}

export function EntityGridCard({ title, subtitle, photoUri, onPress }: EntityGridCardProps) {
  const { width } = useWindowDimensions();
  // 2 columns with lg outer padding on each side and md gap between columns
  const photoSize = Math.floor((width - spacing.lg * 2 - spacing.md) / 2);

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.85}>
      {photoUri ? (
        <Image
          source={{ uri: photoUri }}
          style={[styles.photo, { width: photoSize, height: photoSize }]}
        />
      ) : (
        <View style={[styles.photoPlaceholder, { width: photoSize, height: photoSize }]}>
          <NoPhotoPlaceholder size={48} />
        </View>
      )}
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  photo: {
    resizeMode: 'cover',
  },
  photoPlaceholder: {
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    padding: spacing.sm,
    gap: 2,
  },
  title: {
    ...typography.body,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
});
