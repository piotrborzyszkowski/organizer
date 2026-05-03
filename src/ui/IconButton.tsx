import React from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../theme/tokens';

interface IconButtonProps {
  name: string;
  onPress: () => void;
  color?: string;
  size?: number;
}

export function IconButton({ name, onPress, color = colors.accent, size = 20 }: IconButtonProps) {
  return (
    <TouchableOpacity style={styles.btn} onPress={onPress} hitSlop={8}>
      <Ionicons name={name as any} size={size} color={color} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});
