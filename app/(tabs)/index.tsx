import React, { useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import { router } from 'expo-router';
import { useDataStore } from '../../src/stores/useDataStore';
import { search } from '../../src/search/index';
import { Card } from '../../src/ui/Card';
import { Button } from '../../src/ui/Button';
import { colors, spacing, radius, typography } from '../../src/theme/tokens';

export default function HomeScreen() {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { searchIndex } = useDataStore();

  function handleQueryChange(text: string) {
    setQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setDebouncedQuery(text), 150);
  }

  const recentItems = useMemo(
    () =>
      searchIndex
        .filter((item) => item.latestPlacementAt !== undefined)
        .sort((a, b) => (b.latestPlacementAt ?? 0) - (a.latestPlacementAt ?? 0))
        .slice(0, 10),
    [searchIndex],
  );

  const searchResults = useMemo(
    () => (debouncedQuery.length >= 2 ? search(searchIndex, debouncedQuery) : []),
    [searchIndex, debouncedQuery],
  );

  const showSearch = debouncedQuery.length >= 2;
  const displayItems = showSearch ? searchResults : recentItems;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Text style={styles.title}>Find your things</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Where did I leave it?"
          placeholderTextColor={colors.textTertiary}
          value={query}
          onChangeText={handleQueryChange}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
        />
        <Button label="Save item location" onPress={() => router.push('/quick-save')} />
      </View>

      {!showSearch && displayItems.length > 0 && (
        <Text style={styles.sectionLabel}>Recent</Text>
      )}

      <FlatList
        data={displayItems}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Card
            itemName={item.name}
            placeName={item.currentPlaceName}
            placeRoom={item.currentPlaceRoom}
            photoUri={item.currentPlacePhotoUri}
            updatedAt={item.latestPlacementAt}
            onPress={() => router.push(`/item/${item.id}`)}
          />
        )}
        ListEmptyComponent={
          showSearch ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>Nothing found for "{debouncedQuery}"</Text>
              <Text style={styles.emptySubtext}>Try different words or save a new location.</Text>
            </View>
          ) : null
        }
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    padding: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  searchInput: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    ...typography.body,
    color: colors.textPrimary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionLabel: {
    ...typography.label,
    color: colors.textSecondary,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    gap: spacing.sm,
  },
  emptyText: {
    ...typography.body,
    color: colors.textPrimary,
  },
  emptySubtext: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
