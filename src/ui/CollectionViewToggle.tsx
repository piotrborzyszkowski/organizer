import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme/tokens';
import type { ViewMode } from '../stores/useViewModePrefs';

interface Props {
  mode: ViewMode;
  onChange: (mode: ViewMode) => void;
}

export function CollectionViewToggle({ mode, onChange }: Props) {
  return (
    <View style={styles.pill}>
      <TouchableOpacity
        style={[styles.btn, mode === 'list' && styles.btnActive]}
        onPress={() => onChange('list')}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 3 }}
      >
        <Ionicons
          name="list-outline"
          size={18}
          color={mode === 'list' ? colors.accent : colors.textTertiary}
        />
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.btn, mode === 'grid' && styles.btnActive]}
        onPress={() => onChange('grid')}
        hitSlop={{ top: 6, bottom: 6, left: 3, right: 6 }}
      >
        <Ionicons
          name="grid-outline"
          size={18}
          color={mode === 'grid' ? colors.accent : colors.textTertiary}
        />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.sm,
    padding: 2,
    gap: 2,
  },
  btn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm - 1,
  },
  btnActive: {
    backgroundColor: colors.surface,
  },
});
