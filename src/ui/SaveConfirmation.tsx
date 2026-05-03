import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Modal,
  Pressable,
  Keyboard,
} from 'react-native';
import { colors, spacing, radius, typography } from '../theme/tokens';

interface SaveConfirmationProps {
  placeName: string;
  placeId: string;
  itemId: string;
  onAddAnother: () => void;
  onViewItem: () => void;
  onViewPlace: () => void;
  onUndo: () => void;
  visible: boolean;
}

export function SaveConfirmation({
  placeName,
  onAddAnother,
  onViewItem,
  onViewPlace,
  onUndo,
  visible,
}: SaveConfirmationProps) {
  const translateY = useRef(new Animated.Value(400)).current;

  useEffect(() => {
    if (visible) {
      Keyboard.dismiss();
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 3,
        speed: 18,
      }).start();
    } else {
      Animated.timing(translateY, {
        toValue: 400,
        duration: 220,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, translateY]);

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent>
      <Pressable style={styles.overlay} onPress={onUndo} />
      <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]}>
        <View style={styles.handle} />

        <View style={styles.savedRow}>
          <View style={styles.checkCircle}>
            <Text style={styles.checkMark}>✓</Text>
          </View>
          <Text style={styles.savedText} numberOfLines={2}>
            Saved to {placeName}
          </Text>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity style={styles.actionBtn} onPress={onAddAnother} activeOpacity={0.7}>
            <Text style={styles.actionLabel}>Add another item</Text>
            <Text style={styles.actionSub}>to this place</Text>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.actionBtn} onPress={onViewItem} activeOpacity={0.7}>
            <Text style={styles.actionLabel}>View item</Text>
            <Text style={styles.actionSub}>see its full history</Text>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.actionBtn} onPress={onViewPlace} activeOpacity={0.7}>
            <Text style={styles.actionLabel}>View place</Text>
            <Text style={styles.actionSub}>see everything stored here</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.undoBtn} onPress={onUndo}>
          <Text style={styles.undoText}>Undo</Text>
        </TouchableOpacity>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingBottom: spacing.xxl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  checkCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '700',
  },
  savedText: {
    ...typography.h3,
    color: colors.textPrimary,
    flex: 1,
  },
  actions: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  actionBtn: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    gap: 2,
  },
  actionLabel: {
    ...typography.body,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  actionSub: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: spacing.lg,
  },
  undoBtn: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  undoText: {
    ...typography.label,
    color: colors.textSecondary,
  },
});
