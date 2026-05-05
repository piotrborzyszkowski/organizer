import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useDataStore } from '../../src/stores/useDataStore';
import { search } from '../../src/search/index';
import { normalizeText } from '../../src/search/normalize';
import { consumePendingToast } from '../../src/stores/pendingToast';
import { useViewModePrefs } from '../../src/stores/useViewModePrefs';
import { useFirstRun } from '../../src/stores/useFirstRun';
import type { Place } from '../../src/repositories/places';
import type { RankableItem } from '../../src/search/rank';
import { EntityCard } from '../../src/ui/EntityCard';
import { EntityGridCard } from '../../src/ui/EntityGridCard';
import { CollectionViewToggle } from '../../src/ui/CollectionViewToggle';
import { SegmentedControl } from '../../src/ui/SegmentedControl';
import { Button } from '../../src/ui/Button';
import { EmptyState } from '../../src/ui/EmptyState';
import { Toast } from '../../src/ui/Toast';
import { FirstRunWelcome } from '../../src/ui/FirstRunWelcome';
import { PlacePicker } from '../../src/ui/PlacePicker';
import { formatPlaceLabel } from '../../src/utils/placeLabel';
import { colors, spacing, radius, typography } from '../../src/theme/tokens';
import { formatRelativeTime } from '../../src/utils/time';
import { createPlacement, deletePlacement } from '../../src/repositories/placements';
import { markPlaceUsed } from '../../src/repositories/places';
import { Ionicons } from '@expo/vector-icons';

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

  const { itemsMode, placesMode, setItemsMode, setPlacesMode } = useViewModePrefs();
  const { firstRunSeen, hydrated: firstRunHydrated } = useFirstRun();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [movePickerVisible, setMovePickerVisible] = useState(false);
  const [undoInfo, setUndoInfo] = useState<{ placementIds: string[]; label: string } | null>(null);
  const selectionMode = selectedIds.size > 0;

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
  const { searchIndex, places, items, refresh } = useDataStore();

  async function handleMoveSelected(place: { id: string; name: string }) {
    setMovePickerVisible(false);
    const ids = Array.from(selectedIds);
    const newPlacementIds: string[] = [];
    for (const itemId of ids) {
      const p = await createPlacement(itemId, place.id);
      newPlacementIds.push(p.id);
    }
    await markPlaceUsed(place.id);
    await refresh();
    const label = formatPlaceLabel(places.find((p) => p.id === place.id) ?? { id: place.id, name: place.name }, placesById);
    setUndoInfo({ placementIds: newPlacementIds, label: `${ids.length} item${ids.length > 1 ? 's' : ''} moved to ${label}` });
    setSelectedIds(new Set());
    setToastMessage(`${ids.length} item${ids.length > 1 ? 's' : ''} moved to ${label}`);
    setToastVisible(true);
  }

  async function handleUndoMove() {
    if (!undoInfo) return;
    for (const pid of undoInfo.placementIds) {
      await deletePlacement(pid);
    }
    setUndoInfo(null);
    await refresh();
    setToastVisible(false);
  }

  const placesById = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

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

  // First-run screen when no data at all
  const showFirstRun =
    firstRunHydrated &&
    !firstRunSeen &&
    places.length === 0 &&
    items.length === 0;

  if (showFirstRun) {
    return <FirstRunWelcome />;
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      {selectionMode ? (
        <View style={styles.selectionHeader}>
          <Text style={styles.selectionCount}>{selectedIds.size} selected</Text>
          <TouchableOpacity onPress={() => setMovePickerVisible(true)} style={styles.selectionAction}>
            <Text style={styles.selectionActionText}>Move to…</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setSelectedIds(new Set())} style={styles.selectionAction}>
            <Text style={styles.selectionCancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text style={styles.appTitle}>Where I Left It</Text>
            <TouchableOpacity
              onPress={() => router.push('/settings')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="settings-outline" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <SegmentedControl
            options={TAB_OPTIONS}
            selectedIndex={tabIndex}
            onChange={setTabIndex}
          />
        </View>
      )}

      {tab === 'items' ? (
        <ItemsTab
          query={itemQuery}
          onQueryChange={handleItemQueryChange}
          items={itemDisplayList}
          showSearch={showItemSearch}
          debouncedQuery={debouncedItemQuery}
          mode={itemsMode}
          onModeChange={setItemsMode}
          placesById={placesById}
          hasPlaces={places.length > 0}
          selectedIds={selectedIds}
          onToggleSelect={(id) => {
            setSelectedIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }}
          onLongPress={(id) => {
            setSelectedIds(new Set([id]));
          }}
        />
      ) : (
        <PlacesTab
          query={placeQuery}
          onQueryChange={setPlaceQuery}
          places={filteredPlaces}
          itemsAtPlace={itemsAtPlace}
          mode={placesMode}
          onModeChange={setPlacesMode}
          placesById={placesById}
        />
      )}

      <View style={styles.footer}>
        {tab === 'items' ? (
          <Button
            label="Add item"
            onPress={() =>
              router.push({
                pathname: '/quick-save',
                params: itemQuery.trim() ? { itemName: itemQuery.trim() } : {},
              })
            }
          />
        ) : (
          <Button
            label="Add place"
            onPress={() =>
              router.push({
                pathname: '/new-place',
                params: placeQuery.trim() ? { defaultName: placeQuery.trim() } : {},
              })
            }
          />
        )}
      </View>

      {movePickerVisible ? (
        <PlacePicker
          places={places}
          onSelect={handleMoveSelected}
          onDismiss={() => setMovePickerVisible(false)}
        />
      ) : null}

      <Toast
        message={toastMessage}
        visible={toastVisible}
        onDismiss={() => {
          setToastVisible(false);
          setUndoInfo(null);
        }}
        onUndo={undoInfo ? handleUndoMove : undefined}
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
  mode: 'list' | 'grid';
  onModeChange: (m: 'list' | 'grid') => void;
  placesById: Map<string, import('../../src/repositories/places').Place>;
  hasPlaces: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onLongPress: (id: string) => void;
}

function ItemsTab({
  query,
  onQueryChange,
  items,
  showSearch,
  debouncedQuery,
  mode,
  onModeChange,
  placesById,
  hasPlaces,
  selectedIds,
  onToggleSelect,
  onLongPress,
}: ItemsTabProps) {
  function itemSubtitle(item: RankableItem): string {
    if (!item.currentPlaceId) return 'No location saved';
    const place = placesById.get(item.currentPlaceId);
    if (!place) return item.currentPlaceName ?? 'Unknown';
    return formatPlaceLabel(place, placesById);
  }

  const header = (
    <View style={styles.listHeader}>
      <View style={styles.searchRow}>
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
        <CollectionViewToggle mode={mode} onChange={onModeChange} />
      </View>
      {!showSearch && items.length > 0 ? (
        <Text style={styles.sectionLabel}>Recent</Text>
      ) : null}
    </View>
  );

  const emptyComponent = showSearch ? (
    <EmptyState
      title={`Nothing found for "${debouncedQuery}"`}
      subtitle="Try different words or add a new item."
    />
  ) : (
    <EmptyState
      title="No items yet"
      subtitle={
        hasPlaces
          ? 'Tap Add item to save where something lives.'
          : 'Create a place first, then add items to it.'
      }
    />
  );

  const selectionMode = selectedIds.size > 0;

  if (mode === 'grid') {
    return (
      <FlatList
        key="items-grid"
        data={items}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        renderItem={({ item }) => (
          <View style={[styles.gridCell, selectedIds.has(item.id) && styles.gridCellSelected]}>
            <EntityGridCard
              title={item.name}
              subtitle={itemSubtitle(item)}
              photoUri={item.currentPlacePhotoUri}
              onPress={() => selectionMode ? onToggleSelect(item.id) : router.push(`/item/${item.id}`)}
            />
          </View>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={emptyComponent}
        contentContainerStyle={styles.gridList}
        keyboardShouldPersistTaps="handled"
      />
    );
  }

  return (
    <FlatList
      key="items-list"
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <View style={selectedIds.has(item.id) ? styles.selectedRow : undefined}>
          <EntityCard
            title={item.name}
            subtitle={itemSubtitle(item)}
            meta={item.latestPlacementAt ? formatRelativeTime(item.latestPlacementAt) : undefined}
            photoUri={item.currentPlacePhotoUri}
            onPress={() => selectionMode ? onToggleSelect(item.id) : router.push(`/item/${item.id}`)}
            onLongPress={() => onLongPress(item.id)}
          />
        </View>
      )}
      ListHeaderComponent={header}
      ListEmptyComponent={emptyComponent}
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
  mode: 'list' | 'grid';
  onModeChange: (m: 'list' | 'grid') => void;
  placesById: Map<string, Place>;
}

function PlacesTab({ query, onQueryChange, places, itemsAtPlace, mode, onModeChange, placesById }: PlacesTabProps) {
  const header = (
    <View style={styles.listHeader}>
      <View style={styles.searchRow}>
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
        <CollectionViewToggle mode={mode} onChange={onModeChange} />
      </View>
      {!query.trim() && places.length > 0 ? (
        <Text style={styles.sectionLabel}>Recent</Text>
      ) : null}
    </View>
  );

  const emptyComponent = (
    <EmptyState
      title={query.trim() ? `No places matching "${query}"` : 'No places yet'}
      subtitle={
        query.trim()
          ? 'Try a different name.'
          : 'Start with a few obvious places — Home, Car, Office.'
      }
    />
  );

  function placeLabel(place: Place): string {
    return formatPlaceLabel(place, placesById);
  }

  function countLabel(placeId: string): string {
    const count = itemsAtPlace.get(placeId) ?? 0;
    return count === 0 ? 'No items' : count === 1 ? '1 item' : `${count} items`;
  }

  if (mode === 'grid') {
    return (
      <FlatList
        key="places-grid"
        data={places}
        keyExtractor={(p) => p.id}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        renderItem={({ item: place }) => (
          <EntityGridCard
            title={placeLabel(place)}
            subtitle={countLabel(place.id)}
            photoUri={place.photoUri}
            onPress={() => router.push(`/place/${place.id}`)}
          />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={emptyComponent}
        contentContainerStyle={styles.gridList}
        keyboardShouldPersistTaps="handled"
      />
    );
  }

  return (
    <FlatList
      key="places-list"
      data={places}
      keyExtractor={(p) => p.id}
      renderItem={({ item: place }) => (
        <EntityCard
          title={placeLabel(place)}
          subtitle={place.room ?? undefined}
          meta={countLabel(place.id)}
          photoUri={place.photoUri}
          onPress={() => router.push(`/place/${place.id}`)}
        />
      )}
      ListHeaderComponent={header}
      ListEmptyComponent={emptyComponent}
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  appTitle: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  listHeader: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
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
  gridList: {
    padding: spacing.lg,
    paddingBottom: spacing.md,
  },
  gridRow: {
    gap: spacing.md,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  selectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  selectionCount: {
    ...typography.body,
    color: colors.textPrimary,
    fontWeight: '600',
    flex: 1,
  },
  selectionAction: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  selectionActionText: {
    ...typography.label,
    color: colors.accent,
  },
  selectionCancelText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  selectedRow: {
    backgroundColor: colors.accentLight,
    borderRadius: radius.md,
    marginHorizontal: 2,
  },
  gridCell: {
    flex: 1,
  },
  gridCellSelected: {
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
});
