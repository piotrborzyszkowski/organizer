import React from 'react';
import { View, Text, Image, StyleSheet, ImageSourcePropType } from 'react-native';
import { colors, spacing, typography } from '../theme/tokens';

interface EmptyStateProps {
  title: string;
  subtitle?: string;
  /** Optional illustration shown above the text (see src/ui/illustrations.ts). */
  image?: ImageSourcePropType;
}

export function EmptyState({ title, subtitle, image }: EmptyStateProps) {
  return (
    <View style={styles.container}>
      {image ? <Image source={image} style={styles.image} resizeMode="contain" /> : null}
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  image: {
    width: 200,
    height: 150,
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.body,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
