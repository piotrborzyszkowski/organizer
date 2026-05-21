import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Category } from '../repositories/categories';
import { colors, spacing, radius, typography } from '../theme/tokens';

interface InlineComboboxProps {
  value: string;
  onChangeText: (text: string) => void;
  suggestions: Category[];
  hasExactMatch: boolean;
  onSelect: (category: Category) => void;
  onCreate: (name: string) => void;
  placeholder?: string;
  selectedCategory: Category | null;
  onClearSelection: () => void;
}

const ROW_HEIGHT = 48;
const MAX_VISIBLE_ROWS = 5;

export function InlineCombobox({
  value,
  onChangeText,
  suggestions,
  hasExactMatch,
  onSelect,
  onCreate,
  placeholder = 'Search or create a category',
  selectedCategory,
  onClearSelection,
}: InlineComboboxProps) {
  const [focused, setFocused] = useState(false);

  const showPanel = focused && (suggestions.length > 0 || (!hasExactMatch && value.trim().length > 0));
  const showCreateRow = !hasExactMatch && value.trim().length > 0;
  const panelRows = showCreateRow ? suggestions.length + 1 : suggestions.length;
  const panelHeight = Math.min(panelRows, MAX_VISIBLE_ROWS) * ROW_HEIGHT;

  function handleSelect(cat: Category) {
    onSelect(cat);
    setFocused(false);
  }

  function handleCreate() {
    onCreate(value.trim());
    setFocused(false);
  }

  return (
    <View style={styles.container}>
      <View style={[styles.inputRow, focused && styles.inputRowFocused]}>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textTertiary}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            // Delay so tapping a row registers before blur hides the panel
            setTimeout(() => setFocused(false), 150);
          }}
          autoCapitalize="words"
          autoCorrect={false}
          accessibilityRole="combobox"
          accessibilityState={{ expanded: showPanel }}
        />
        {selectedCategory && value === selectedCategory.name ? (
          <TouchableOpacity
            onPress={onClearSelection}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Clear category"
          >
            <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
          </TouchableOpacity>
        ) : null}
      </View>

      {showPanel ? (
        <View style={[styles.panel, { maxHeight: panelHeight }]}>
          <FlatList
            data={suggestions}
            keyExtractor={(c) => c.id}
            keyboardShouldPersistTaps="always"
            scrollEnabled={panelRows > MAX_VISIBLE_ROWS}
            ListHeaderComponent={
              showCreateRow ? (
                <TouchableOpacity
                  style={styles.createRow}
                  onPress={handleCreate}
                  activeOpacity={0.75}
                >
                  <Ionicons name="add" size={16} color={colors.accent} style={styles.createIcon} />
                  <Text style={styles.createText}>Create category "{value.trim()}"</Text>
                </TouchableOpacity>
              ) : null
            }
            renderItem={({ item: cat }) => (
              <TouchableOpacity
                style={[styles.row, selectedCategory?.id === cat.id && styles.rowSelected]}
                onPress={() => handleSelect(cat)}
                activeOpacity={0.75}
              >
                <Text style={styles.rowText} numberOfLines={1}>{cat.name}</Text>
                {selectedCategory?.id === cat.id ? (
                  <Ionicons name="checkmark" size={16} color={colors.accent} />
                ) : null}
              </TouchableOpacity>
            )}
            ListEmptyComponent={null}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 0,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  inputRowFocused: {
    borderColor: colors.accent,
  },
  input: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    padding: 0,
  },
  panel: {
    marginTop: 2,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ROW_HEIGHT,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.xs,
  },
  createIcon: {
    marginRight: 2,
  },
  createText: {
    ...typography.body,
    color: colors.accent,
    fontWeight: '600',
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ROW_HEIGHT,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  rowSelected: {
    backgroundColor: colors.accentLight,
  },
  rowText: {
    ...typography.body,
    color: colors.textPrimary,
    flex: 1,
  },
});
