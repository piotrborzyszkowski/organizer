import React, { useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
} from 'react-native';
import { router } from 'expo-router';
import { useDataStore } from '../../src/stores/useDataStore';
import { search } from '../../src/search/index';
import { normalizeText } from '../../src/search/normalize';
import type { Place } from '../../src/repositories/places';
import type { RankableItem } from '../../src/search/rank';
import { Card } from '../../src/ui/Card';
import { PlacePhoto } from '../../src/ui/PlacePhoto';
import { colors, spacing, radius, typography } from '../../src/theme/tokens';
import { formatRelativeTime } from '../../src/utils/time';

type Tab = 'items' | 'places';

export default function HomeScreen() {
  const [tab, setTab] = useState<Tab>('items');
  const [itemQuery, setItemQuery] = useState('');
  const [placeQuery, setPlaceQuery] = useState('');
  const [debouncedItemQuery, setDebouncedItemQuery] = useState('');
  const itemDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tab, tab === 'items' && styles.tabActive]}
          onPress={() => setTab('items')}
          activeOpacity={0.7}
        >
          <Text style={[styles.tabLabel, tab === 'items' && styles.tabLabelActive]}>Items</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'places' && styles.tabActive]}
          onPress={() => setTab('places')}
          activeOpacity={0.7}
        >
          <Text style={[styles.tabLabel, tab === 'places' && styles.tabLabelActive]}>Places</Text>
        </TouchableOpacity>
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
        <Card
          itemName={item.name}
          placeName={item.currentPlaceName}
          placeRoom={item.currentPlaceRoom}
          photoUri={item.currentPlacePhotoUri}
          updatedAt={item.latestPlacementAt}
          onPress={() => router.push(`/item/${item.id}`)}
        />
      )}
      ListHeaderComponent={
        <View style={styles.tabHeader}>
          <TextInput
            style={styles.searchInput}
            placeholder="What item are you looking for?"
            placeholderTextColor={colors.textTertiary}
            value={query}
            onChangeText={onQueryChange}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            returnKeyType="search"
          />
          <TouchableOpacity
            style={styles.newItemRow}
            onPress={() =>
              router.push({
                pathname: '/quick-save',
                params: query.trim() ? { itemName: query.trim() } : {},
              })
            }
            activeOpacity={0.7}
          >
            <Text style={styles.newItemText}>+ New item</Text>
          </TouchableOpacity>
          {!showSearch && items.length > 0 ? (
            <Text style={styles.sectionLabel}>Recent</Text>
          ) : null}
        </View>
      }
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
        return (
          <TouchableOpacity
            style={styles.placeCard}
            onPress={() => router.push(`/place/${place.id}`)}
            activeOpacity={0.85}
          >
            <PlacePhoto uri={place.photoUri} size={52} />
            <View style={styles.placeInfo}>
              <Text style={styles.placeName} numberOfLines={1}>
                {place.name}
              </Text>
              {place.room ? (
                <Text style={styles.placeRoom} numberOfLines={1}>
                  {place.room}
                </Text>
              ) : null}
              <Text style={styles.placeItemCount}>
                {count === 0 ? 'No items' : count === 1 ? '1 item' : `${count} items`}
              </Text>
            </View>
            <Text style={styles.placeTime}>{formatRelativeTime(place.updatedAt)}</Text>
          </TouchableOpacity>
        );
      }}
      ListHeaderComponent={
        <View style={styles.tabHeader}>
          <TextInput
            style={styles.searchInput}
            placeholder="What place are you looking for?"
            placeholderTextColor={colors.textTertiary}
            value={query}
            onChangeText={onQueryChange}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
          <TouchableOpacity
            style={styles.newPlaceRow}
            onPress={() =>
              router.push({
                pathname: '/new-place',
                params: query.trim() ? { defaultName: query.trim() } : {},
              })
            }
            activeOpacity={0.7}
          >
            <Text style={styles.newPlaceText}>+ New place</Text>
          </TouchableOpacity>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>
            {query.trim() ? `No places matching "${query}"` : 'No places yet'}
          </Text>
          <Text style={styles.emptySubtext}>
            {query.trim() ? 'Try a different name.' : 'Add your first place above.'}
          </Text>
        </View>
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
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.md,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: colors.accent,
  },
  tabLabel: {
    ...typography.label,
    color: colors.textSecondary,
  },
  tabLabelActive: {
    color: colors.accent,
    fontWeight: '600',
  },
  tabHeader: {
    gap: spacing.md,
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
    marginTop: spacing.xs,
  },
  list: {
    padding: spacing.lg,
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
    textAlign: 'center',
  },
  emptySubtext: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  placeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  placeInfo: {
    flex: 1,
    gap: 2,
  },
  placeName: {
    ...typography.body,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  placeRoom: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  placeItemCount: {
    ...typography.caption,
    color: colors.textTertiary,
    marginTop: 2,
  },
  placeTime: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  newItemRow: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.accent,
    borderStyle: 'dashed',
    alignItems: 'center',
  },
  newItemText: {
    ...typography.label,
    color: colors.accent,
  },
  newPlaceRow: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.accent,
    borderStyle: 'dashed',
    alignItems: 'center',
  },
  newPlaceText: {
    ...typography.label,
    color: colors.accent,
  },
});
