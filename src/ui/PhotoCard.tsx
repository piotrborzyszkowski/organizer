import React from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { colors, spacing, radius, typography } from '../theme/tokens';

interface PhotoCardProps {
  photoUri: string | null | undefined;
  /** Called when the user taps "Add photo" or "Change photo". */
  onEditPress: () => void;
  /** Show a spinner overlay and disable taps while a mutation runs. */
  busy?: boolean;
  /** Override the image size in the with-photo state. */
  photoSize?: number;
}

/**
 * Unified photo display for item / place detail screens.
 *  - No photo: dashed placeholder card with centered icon + "Add photo" label
 *    (whole card is tappable and opens the edit action sheet).
 *  - With photo: tappable image (opens preview), with a "Change photo"
 *    secondary button directly below.
 */
export function PhotoCard({ photoUri, onEditPress, busy = false, photoSize = 160 }: PhotoCardProps) {
  const router = useRouter();

  function openPreview() {
    if (!photoUri) return;
    router.push({ pathname: '/photo-viewer', params: { uri: photoUri } });
  }

  if (!photoUri) {
    return (
      <TouchableOpacity
        style={styles.placeholder}
        onPress={onEditPress}
        activeOpacity={0.75}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel="Add photo"
      >
        <Ionicons name="camera-outline" size={28} color={colors.textTertiary} />
        <Text style={styles.placeholderText}>Add photo</Text>
        {busy ? (
          <ActivityIndicator size="small" color={colors.accent} style={styles.busySpinner} />
        ) : null}
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.withPhoto}>
      <TouchableOpacity
        onPress={openPreview}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Preview photo"
        disabled={busy}
      >
        <Image
          source={{ uri: photoUri }}
          style={[styles.image, { width: photoSize, height: photoSize }]}
          resizeMode="cover"
        />
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.changeButton}
        onPress={onEditPress}
        activeOpacity={0.75}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel="Change photo"
      >
        {busy ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <Text style={styles.changeButtonText}>Change photo</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    alignSelf: 'center',
    width: 160,
    height: 160,
    borderRadius: radius.md,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
  },
  placeholderText: {
    ...typography.label,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  busySpinner: {
    position: 'absolute',
    bottom: spacing.sm,
  },
  withPhoto: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  image: {
    borderRadius: radius.md,
  },
  changeButton: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changeButtonText: {
    ...typography.label,
    color: colors.accent,
    fontWeight: '600',
  },
});
