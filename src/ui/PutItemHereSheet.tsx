import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDataStore } from '../stores/useDataStore';
import { searchItemsAsync } from '../search/index';
import { placeItemHere } from '../repositories/itemPlacement';
import { findOrCreateItem } from '../repositories/items';
import { formatPlaceLabel } from '../utils/placeLabel';
import { NoPhotoPlaceholder } from './NoPhotoPlaceholder';
import { colors, spacing, radius, typography } from '../theme/tokens';
import type { RankableItem } from '../search/rank';

interface PutItemHereSheetProps {
  visible: boolean;
  placeId: string;
  /** Already formatted as "Parent → Child" where applicable */
  placeName: string;
  onDismiss: () => void;
}

type InlineKind = 'success' | 'muted';

export function PutItemHereSheet({ visible, placeId, placeName, onDismiss }: PutItemHereSheetProps) {
  const { searchIndex, items, places, inHandMap, refresh } = useDataStore();

  const placesById = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<RankableItem[]>([]);
  const [inlineMessage, setInlineMessage] = useState<string | null>(null);
  const [inlineKind, setInlineKind] = useState<InlineKind>('success');

  const inputRef = useRef<TextInput>(null);
  const inlineTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inlineOpacity = useRef(new Animated.Value(0)).current;
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-focus on open
  useEffect(() => {
    if (visible) {
      setQuery('');
      setResults([]);
      setInlineMessage(null);
      const t = setTimeout(() => inputRef.current?.focus(), 100);
      return () => clearTimeout(t);
    }
  }, [visible]);

  // Debounced search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) {
      setResults([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      const found = await searchItemsAsync(query, searchIndex);
      setResults(found.slice(0, 30));
    }, 100);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, searchIndex]);

  function showInline(message: string, kind: InlineKind) {
    if (inlineTimerRef.current) clearTimeout(inlineTimerRef.current);
    setInlineMessage(message);
    setInlineKind(kind);
    Animated.timing(inlineOpacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    inlineTimerRef.current = setTimeout(() => {
      Animated.timing(inlineOpacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() =>
        setInlineMessage(null),
      );
    }, 1500);
  }

  function clearAndRefocus() {
    setQuery('');
    setResults([]);
    setTimeout(() => inputRef.current?.focus(), 50);
  }

  async function submit(item: RankableItem) {
    const inHandMovement = inHandMap.get(item.id);
    const isPlacedHere = item.currentPlaceId === placeId && !inHandMovement;

    if (isPlacedHere) {
      showInline(`${item.name} is already here`, 'muted');
      clearAndRefocus();
      return;
    }

    // Capture verb before write
    const isReturn = inHandMovement?.takenFromPlaceId === placeId;

    try {
      await placeItemHere(item.id, placeId);
      await refresh();
      const verb = isReturn ? 'Returned' : 'Placed';
      showInline(`${verb}: ${item.name}`, 'success');
    } catch {
      showInline("Couldn't place item — try again", 'muted');
    }
    clearAndRefocus();
  }

  async function handleCreateAndPlace() {
    const name = query.trim();
    if (!name) return;
    try {
      const item = await findOrCreateItem(name);
      await refresh();
      await placeItemHere(item.id, placeId);
      await refresh();
      showInline(`Created and placed: ${item.name}`, 'success');
    } catch {
      showInline("Couldn't create item — try again", 'muted');
    }
    clearAndRefocus();
  }

  const hasQuery = query.trim().length > 0;
  const noResults = hasQuery && results.length === 0;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onDismiss}>
      {/* Backdrop */}
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onDismiss} />

      <KeyboardAvoidingView
        style={styles.sheetWrap}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        pointerEvents="box-none"
      >
        <View style={styles.sheet}>
          {/* Sheet header */}
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle} numberOfLines={1}>
              Put item in {placeName}
            </Text>
            <TouchableOpacity onPress={onDismiss} hitSlop={12} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Inline confirmation strip */}
          {inlineMessage ? (
            <Animated.View
              style={[
                styles.inlineStrip,
                inlineKind === 'muted' ? styles.inlineStripMuted : styles.inlineStripSuccess,
                { opacity: inlineOpacity },
              ]}
            >
              <Text
                style={[
                  styles.inlineText,
                  inlineKind === 'muted' ? styles.inlineTextMuted : styles.inlineTextSuccess,
                ]}
                numberOfLines={1}
              >
                {inlineMessage}
              </Text>
            </Animated.View>
          ) : null}

          {/* Search input */}
          <View style={styles.searchRow}>
            <Ionicons
              name="search-outline"
              size={18}
              color={colors.textTertiary}
              style={styles.searchIcon}
            />
            <TextInput
              ref={inputRef}
              style={styles.searchInput}
              placeholder="Search items"
              placeholderTextColor={colors.textTertiary}
              accessibilityLabel="Search items"
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => {
                if (results.length > 0) submit(results[0]);
              }}
            />
            {query.length > 0 ? (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Results list */}
          <ScrollView
            style={styles.resultsList}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.resultsContent}
          >
            {results.map((item, index) => {
              const isHighlighted = index === 0;
              // Build "From {currentPlace}" subtitle
              let fromLabel: string | null = null;
              if (item.currentPlaceId) {
                const cp = placesById.get(item.currentPlaceId);
                if (cp) {
                  fromLabel = `From ${formatPlaceLabel(cp, placesById)}`;
                } else if (item.currentPlaceName) {
                  fromLabel = item.currentPlaceParentName
                    ? `From ${item.currentPlaceParentName} → ${item.currentPlaceName}`
                    : `From ${item.currentPlaceName}`;
                }
              }

              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.resultRow, isHighlighted && styles.resultRowHighlighted]}
                  onPress={() => submit(item)}
                  activeOpacity={0.7}
                >
                  {isHighlighted && <View style={styles.highlightBar} />}
                  <View style={styles.resultThumb}>
                    {item.photoUri ? (
                      <Image source={{ uri: item.photoUri }} style={styles.resultThumbImage} />
                    ) : (
                      <NoPhotoPlaceholder size={44} />
                    )}
                  </View>
                  <View style={styles.resultInfo}>
                    <Text style={styles.resultName} numberOfLines={1}>{item.name}</Text>
                    {fromLabel ? (
                      <Text style={styles.resultFrom} numberOfLines={1}>{fromLabel}</Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              );
            })}

            {noResults ? (
              <TouchableOpacity
                style={styles.createRow}
                onPress={handleCreateAndPlace}
                activeOpacity={0.7}
              >
                <Text style={styles.createText}>
                  Create &quot;{query.trim()}&quot; and put here
                </Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheetWrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    maxHeight: '75%',
    paddingBottom: Platform.OS === 'ios' ? spacing.xl : spacing.lg,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sheetTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    flex: 1,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  // Inline strip
  inlineStrip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  inlineStripSuccess: {
    backgroundColor: colors.accentLight,
  },
  inlineStripMuted: {
    backgroundColor: colors.surfaceElevated,
  },
  inlineText: {
    ...typography.bodySmall,
    fontWeight: '500',
  },
  inlineTextSuccess: {
    color: colors.accent,
  },
  inlineTextMuted: {
    color: colors.textSecondary,
  },
  // Search input
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
  },
  searchIcon: {
    paddingVertical: spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    paddingVertical: spacing.sm + 2,
  },
  // Results
  resultsList: {
    flexGrow: 0,
  },
  resultsContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.xs,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  resultRowHighlighted: {
    backgroundColor: colors.accentLight,
    paddingHorizontal: spacing.xs,
    marginHorizontal: -spacing.xs,
  },
  highlightBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: colors.accent,
    borderRadius: 1.5,
  },
  resultThumb: { width: 44, height: 44, marginLeft: spacing.xs },
  resultThumbImage: { width: 44, height: 44, borderRadius: radius.sm, resizeMode: 'cover' },
  resultInfo: { flex: 1, gap: 2 },
  resultName: { ...typography.body, fontWeight: '500', color: colors.textPrimary },
  resultFrom: { ...typography.caption, color: colors.textSecondary },
  // Create row
  createRow: {
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.accentLight,
    borderRadius: radius.sm,
    marginTop: spacing.xs,
  },
  createText: {
    ...typography.body,
    color: colors.accent,
    fontWeight: '600',
  },
});
