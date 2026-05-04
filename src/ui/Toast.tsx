import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { colors, spacing, radius, typography } from '../theme/tokens';

interface ToastProps {
  message: string;
  onDismiss: () => void;
  visible: boolean;
  onUndo?: () => void;
}

export function Toast({ message, onUndo, onDismiss, visible }: ToastProps) {
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
      const timer = setTimeout(onDismiss, 5000);
      return () => clearTimeout(timer);
    } else {
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start();
    }
  }, [visible, onDismiss, opacity]);

  if (!visible) return null;

  return (
    <Animated.View style={[styles.container, { opacity }]}>
      <Text style={styles.message} numberOfLines={1}>
        {message}
      </Text>
      {onUndo ? (
        <TouchableOpacity onPress={onUndo} style={styles.undoBtn} hitSlop={8}>
          <Text style={styles.undoText}>Undo</Text>
        </TouchableOpacity>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 90,
    left: spacing.lg,
    right: spacing.lg,
    backgroundColor: colors.textPrimary,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  message: {
    ...typography.body,
    color: colors.white,
    flex: 1,
  },
  undoBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  undoText: {
    ...typography.label,
    color: colors.accent,
    fontWeight: '600',
  },
});
