import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  SafeAreaView,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useDataStore } from '../../src/stores/useDataStore';
import { search } from '../../src/search/index';
import { normalizeText } from '../../src/search/normalize';
import { consumePendingToast } from '../../src/stores/pendingToast';
import type { Place } from '../../src/repositories/places';
import type { RankableItem } from '../../src/search/rank';
import { EntityCard } from '../../src/ui/EntityCard';
import { SegmentedControl } from '../../src/ui/SegmentedControl';
import { Button } from '../../src/ui/Button';
import { EmptyState } from '../../src/ui/EmptyState';
import { Toast } from '../../src/ui/Toast';
import { colors, spacing, radius, typography } from '../../src/theme/tokens';
import { formatRelativeTime } from '../../src/utils/time';

type Tab = 'items' | 'places';
const TAB_OPTIONS = ['Items', 'Places'];

export default function HomeScreen() {
  const [tabIndex, setTabIndex] = useState(0);
  const [itemQuery, setItemQuery] = useState('');
  const [placeQuery, setPlaceQuery] = useState('');
  const [debouncedItemQuery, setDebouncedItemQuery] = useState('');
  const itemDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const msg = consumePendingToast();
      if (msg) {
        setToastMessage(msg);
        setToastVisible(true);
      }
    }, []),
  );

  const tab: Tab = tabIndex === 0 ? 'items' : 'places';
  const { searchIndex, places } = useDataStore();

  function handleItemQueryChange(text: string) {
    setItemQuery(text);
    if (itemDebounceRef.current) clearTimeout(itemDebounceRef.current);
    itemDebounceRef.current = setTimeout(() => setDebouncedItemQuery(text), 150);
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
    () => (debouncedItemQuery.length >= 2 ? search(searchIndex, debouncedItemQuery) : []),
    [searchIndex, debouncedItemQuery],
  );

  const showItemSearch = debouncedItemQuery.length >= 2;
  const itemDisplayList = showItemSearch ? searchResults : recentItems;

  const recentPlaces = useMemo(
    () => [...places].sort((a, b) => b.updatedAt - a.updatedAt),
    [places],
  );

  const filteredPlaces = useMemo(() => {
    if (!placeQuery.trim()) return recentPlaces;
    const q = normalizeText(placeQuery);
    return recentPlaces.filter((p) =>
      normalizeText([p.name, p.room ?? '', p.notes ?? ''].join(' ')).includes(q),
    );
  }, [recentPlaces, placeQuery]);

  const itemsAtPlace = useMemo(() => {
    const map = new Map<string, number>();
    searchIndex.forEach((item) => {
      if (item.currentPlaceId) {
        map.set(item.currentPlaceId, (map.get(item.currentPlaceId) ?? 0) + 1);
      }
    });
    return map;
  }, [searchIndex]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Text style={styles.appTitle}>Where I Left It</Text>
        <SegmentedControl
          options={TAB_OPTIONS}
          selectedIndex={tabIndex}
          onChange={setTabIndex}
        />
      </View>

      {tab === 'items' ? (
        <ItemsTab
          query={itemQuery}
          onQueryChange={handleItemQueryChange}
          items={itemDisplayList}
          showSearch={showItemSearch}
          debouncedQuery={debouncedItemQuery}
        />
      ) : (
        <PlacesTab
          query={placeQuery}
          onQueryChange={setPlaceQuery}
          places={filteredPlaces}
          itemsAtPlace={itemsAtPlace}
        />
      )}

      <View style={styles.footer}>
        {tab === 'items' ? (
          <Button label="Add item" onPress={() => router.push('/new-item')} />
        ) : (
          <Button label="Add place" onPress={() => router.push('/new-place')} />
        )}
      </View>

      <Toast
        message={toastMessage}
        visible={toastVisible}
        onDismiss={() => setToastVisible(false)}
      />
    </SafeAreaView>
  );
}

// ─── Items tab ────────────────────────────────────────────────────────────────

interface ItemsTabProps {
  query: string;
  onQueryChange: (text: string) => void;
  items: RankableItem[];
  showSearch: boolean;
  debouncedQuery: string;
}

function ItemsTab({ query, onQueryChange, items, showSearch, debouncedQuery }: ItemsTabProps) {
  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <EntityCard
          title={item.name}
          subtitle={
            item.currentPlaceName
              ? item.currentPlaceRoom
                ? `${item.currentPlaceName} · ${item.currentPlaceRoom}`
                : item.currentPlaceName
              : 'No location saved'
          }
          meta={item.latestPlacementAt ? formatRelativeTime(item.latestPlacementAt) : undefined}
          photoUri={item.currentPlacePhotoUri}
          onPress={() => router.push(`/item/${item.id}`)}
        />
      )}
      ListHeaderComponent={
        <View style={styles.listHeader}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search items…"
            placeholderTextColor={colors.textTertiary}
            value={query}
            onChangeText={onQueryChange}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            returnKeyType="search"
          />
          {!showSearch && items.length > 0 ? (
            <Text style={styles.sectionLabel}>Recent</Text>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        showSearch ? (
          <EmptyState
            title={`Nothing found for "${debouncedQuery}"`}
            subtitle="Try different words or add a new item."
          />
        ) : (
          <EmptyState
            title="No items yet"
            subtitle="Tap Add item to get started."
          />
        )
      }
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
    />
  );
}

// ─── Places tab ───────────────────────────────────────────────────────────────

interface PlacesTabProps {
  query: string;
  onQueryChange: (text: string) => void;
  places: Place[];
  itemsAtPlace: Map<string, number>;
}

function PlacesTab({ query, onQueryChange, places, itemsAtPlace }: PlacesTabProps) {
  return (
    <FlatList
      data={places}
      keyExtractor={(p) => p.id}
      renderItem={({ item: place }) => {
        const count = itemsAtPlace.get(place.id) ?? 0;
        const countLabel =
          count === 0 ? 'No items' : count === 1 ? '1 item' : `${count} items`;
        return (
          <EntityCard
            title={place.name}
            subtitle={place.room ?? undefined}
            meta={countLabel}
            photoUri={place.photoUri}
            onPress={() => router.push(`/place/${place.id}`)}
          />
        );
      }}
      ListHeaderComponent={
        <View style={styles.listHeader}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search places…"
            placeholderTextColor={colors.textTertiary}
            value={query}
            onChangeText={onQueryChange}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
          {!query.trim() && places.length > 0 ? (
            <Text style={styles.sectionLabel}>Recent</Text>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        <EmptyState
          title={query.trim() ? `No places matching "${query}"` : 'No places yet'}
          subtitle={query.trim() ? 'Try a different name.' : 'Tap Add place to get started.'}
        />
      }
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
    />
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.background,
  },
  appTitle: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  listHeader: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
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
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  list: {
    padding: spacing.lg,
    paddingBottom: spacing.md,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
