import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { Stack } from 'expo-router';
import { exportData } from '../src/utils/export';
import { colors, spacing, radius, typography } from '../src/theme/tokens';

export default function SettingsScreen() {
  const [exporting, setExporting] = useState(false);

  async function handleExport() {
    setExporting(true);
    try {
      await exportData();
    } catch {
      Alert.alert('Export failed', 'Could not generate the export file. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Settings' }} />
      <View style={styles.container}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Data</Text>
          <TouchableOpacity style={styles.row} onPress={handleExport} disabled={exporting} activeOpacity={0.7}>
            <View style={styles.rowContent}>
              <Text style={styles.rowTitle}>Export your data</Text>
              <Text style={styles.rowSub}>
                Saves a JSON file with all your places, items, and placements.
              </Text>
            </View>
            {exporting ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : null}
          </TouchableOpacity>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.label,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowContent: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    ...typography.body,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  rowSub: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
});
