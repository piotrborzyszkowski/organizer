import React from 'react';
import { TouchableOpacity, View, Text, Image, StyleSheet } from 'react-native';
import { NoPhotoPlaceholder } from './NoPhotoPlaceholder';
import { colors, spacing, radius, typography } from '../theme/tokens';

interface EntityCardProps {
  title: string;
  subtitle?: string;
  meta?: string;
  photoUri?: string;
  thumbnailSize?: number;
  onPress: () => void;
  onLongPress?: () => void;
}

export function EntityCard({
  title,
  subtitle,
  meta,
  photoUri,
  thumbnailSize = 52,
  onPress,
  onLongPress,
}: EntityCardProps) {
  return (
    <TouchableOpacity style={styles.card} onPress={onPress} onLongPress={onLongPress} activeOpacity={0.85}>
      {photoUri ? (
        <Image
          source={{ uri: photoUri }}
          style={{ width: thumbnailSize, height: thumbnailSize, borderRadius: radius.md }}
          resizeMode="cover"
        />
      ) : (
        <NoPhotoPlaceholder size={thumbnailSize} />
      )}
      <View style={styles.content}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
        {meta ? (
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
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
  title: {
    ...typography.body,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  subtitle: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  meta: {
    ...typography.caption,
    color: colors.textTertiary,
    marginTop: 2,
  },
});
