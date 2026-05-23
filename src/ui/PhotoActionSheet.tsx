import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, radius, typography } from '../theme/tokens';

interface PhotoActionSheetProps {
  visible: boolean;
  hasPhoto: boolean;
  onTakePhoto: () => void;
  onChooseFromLibrary: () => void;
  onRemove?: () => void;
  onDismiss: () => void;
}

export function PhotoActionSheet({
  visible,
  hasPhoto,
  onTakePhoto,
  onChooseFromLibrary,
  onRemove,
  onDismiss,
}: PhotoActionSheetProps) {
  const insets = useSafeAreaInsets();

  function handle(action: () => void) {
    onDismiss();
    setTimeout(action, 0);
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <Pressable style={styles.overlay} onPress={onDismiss} />
      <View style={[styles.sheet, { paddingBottom: spacing.md + insets.bottom }]}>
        <TouchableOpacity
          style={styles.action}
          onPress={() => handle(onTakePhoto)}
          accessibilityLabel="Take photo"
          accessibilityRole="button"
        >
          <Text style={styles.actionText}>Take photo</Text>
        </TouchableOpacity>
        <View style={styles.divider} />
        <TouchableOpacity
          style={styles.action}
          onPress={() => handle(onChooseFromLibrary)}
          accessibilityLabel="Choose from library"
          accessibilityRole="button"
        >
          <Text style={styles.actionText}>Choose from library</Text>
        </TouchableOpacity>
        {hasPhoto && onRemove ? (
          <>
            <View style={styles.divider} />
            <TouchableOpacity
              style={styles.action}
              onPress={() => handle(onRemove)}
              accessibilityLabel="Remove photo"
              accessibilityRole="button"
            >
              <Text style={[styles.actionText, styles.destructiveText]}>Remove photo</Text>
            </TouchableOpacity>
          </>
        ) : null}
        <View style={styles.cancelGap} />
        <TouchableOpacity
          style={[styles.action, styles.cancelAction]}
          onPress={onDismiss}
          accessibilityLabel="Cancel"
          accessibilityRole="button"
        >
          <Text style={[styles.actionText, styles.cancelText]}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  action: {
    backgroundColor: colors.surface,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  actionText: {
    ...typography.body,
    color: colors.accent,
    fontWeight: '500',
  },
  destructiveText: {
    color: colors.destructive,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  cancelGap: {
    height: spacing.sm,
  },
  cancelAction: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  cancelText: {
    color: colors.textPrimary,
    fontWeight: '600',
  },
});
