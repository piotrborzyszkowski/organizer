import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, radius, typography } from '../theme/tokens';

interface PhotoActionSheetProps {
  visible: boolean;
  hasPhoto: boolean;
  onTakePhoto: () => void;
  onChooseFromDevice: () => void;
  onRemovePhoto?: () => void;
  onDismiss: () => void;
}

/** Bottom action sheet with Take/Choose/Remove(if photo)/Cancel options. */
export function PhotoActionSheet({
  visible,
  hasPhoto,
  onTakePhoto,
  onChooseFromDevice,
  onRemovePhoto,
  onDismiss,
}: PhotoActionSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onDismiss}>
      <Pressable style={styles.backdrop} onPress={onDismiss} />
      <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheetWrap}>
        <View style={styles.sheet}>
          <SheetButton
            icon="camera-outline"
            label="Take photo"
            onPress={() => { onDismiss(); onTakePhoto(); }}
          />
          <View style={styles.divider} />
          <SheetButton
            icon="image-outline"
            label="Choose from library"
            onPress={() => { onDismiss(); onChooseFromDevice(); }}
          />
          {hasPhoto && onRemovePhoto ? (
            <>
              <View style={styles.divider} />
              <SheetButton
                icon="trash-outline"
                label="Remove photo"
                color={colors.destructive}
                onPress={() => { onDismiss(); onRemovePhoto(); }}
              />
            </>
          ) : null}
        </View>
        <TouchableOpacity style={styles.cancelBtn} onPress={onDismiss} activeOpacity={0.75}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
      </SafeAreaView>
    </Modal>
  );
}

function SheetButton({
  icon,
  label,
  color,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color?: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={20} color={color ?? colors.textPrimary} />
      <Text style={[styles.rowText, color ? { color } : null]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheetWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: 52,
  },
  rowText: {
    ...typography.body,
    color: colors.textPrimary,
  },
  cancelBtn: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    ...typography.body,
    color: colors.accent,
    fontWeight: '600',
  },
});
