import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { usePendingPhoto } from '../src/stores/pendingPhoto';
import { useRemoteFlag } from '../src/stores/useRemoteConfig';
import { recognize, type RecognitionOutcome } from '../src/services/recognition';
import { useRecommendations } from '../src/stores/useRecommendations';
import { createItem } from '../src/repositories/items';
import { createPlacement } from '../src/repositories/placements';
import { updatePlaceTimestamp } from '../src/repositories/places';
import { take } from '../src/repositories/movements';
import {
  createOrGetCategory,
  touchCategory,
  rankCategoriesInMemory,
  hasExactCategoryMatch,
  type Category,
} from '../src/repositories/categories';
import { useDataStore } from '../src/stores/useDataStore';
import { usePendingNewPlace } from '../src/stores/usePendingNewPlace';
import { setPendingToast } from '../src/stores/pendingToast';
import { Button } from '../src/ui/Button';
import { NoPhotoPlaceholder } from '../src/ui/NoPhotoPlaceholder';
import { PlacePicker } from '../src/ui/PlacePicker';
import { InlineCombobox } from '../src/ui/InlineCombobox';
import { FormShell, Field } from '../src/ui/FormShell';
import { colors, spacing, radius, typography } from '../src/theme/tokens';

export default function NewItemScreen() {
  const rawParams = useLocalSearchParams<{ defaultName?: string }>();
  const defaultName = Array.isArray(rawParams.defaultName)
    ? rawParams.defaultName[0]
    : rawParams.defaultName;

  const { places, categories, refresh } = useDataStore();

  // When this flag is on, the add flow starts at photo capture and runs
  // recognition before revealing the form. Read once at mount so a late
  // remote-config refresh doesn't yank the user mid-flow.
  const startFromCameraFlag = useRemoteFlag('ItemAddingStartFromCamera');

  // Optional progressive enhancement: after a successful add, fetch accessory
  // suggestions and (on success) show the recommendation tray. Gated by a flag
  // and fully non-blocking relative to item creation.
  const recommendationsEnabled = useRemoteFlag('OrganizerAccessorySuggestionsEnabled');
  const requestRecommendations = useRecommendations((s) => s.requestRecommendations);
  const [phase, setPhase] = useState<'capture' | 'recognizing' | 'form'>(
    startFromCameraFlag ? 'capture' : 'form',
  );

  const cameraRequestId = useRef(`camera-${Date.now()}-${Math.random().toString(36).slice(2)}`).current;
  const pendingPhotoRequestId = usePendingPhoto((s) => s.requestId);
  const pendingPhotoUri = usePendingPhoto((s) => s.uri);
  const clearPendingPhoto = usePendingPhoto((s) => s.clear);

  const [name, setName] = useState(defaultName ?? '');
  const [nameError, setNameError] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<{ id: string; name: string } | null>(null);
  const [categoryInput, setCategoryInput] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [placePicker, setPlacePicker] = useState(false);

  // Recognition state. `recognizedTags` are persisted as backend metadata only.
  const [recognizedTags, setRecognizedTags] = useState<string[]>([]);
  const [rateLimited, setRateLimited] = useState(false);
  const recognizingRef = useRef(false);
  const recognizeAbortRef = useRef<AbortController | null>(null);

  const recentCategories = useMemo(
    () => [...categories].sort((a, b) => b.lastUsedAt - a.lastUsedAt).slice(0, 5),
    [categories],
  );

  const categorySuggestions = useMemo(() => {
    if (!categoryInput.trim()) return recentCategories;
    return rankCategoriesInMemory(categories, categoryInput);
  }, [categoryInput, categories, recentCategories]);

  const categoryExactMatch = useMemo(
    () => categoryInput.trim() ? hasExactCategoryMatch(categories, categoryInput) : false,
    [categoryInput, categories],
  );

  useEffect(() => {
    if (pendingPhotoRequestId === cameraRequestId && pendingPhotoUri) {
      handlePhotoAcquired(pendingPhotoUri);
      clearPendingPhoto();
    }
  }, [pendingPhotoRequestId, pendingPhotoUri]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stop any in-flight recognition if the screen unmounts.
  useEffect(() => () => recognizeAbortRef.current?.abort(), []);

  function applyRecognition(outcome: RecognitionOutcome) {
    if (outcome.kind === 'recognized') {
      // Only fill fields the user hasn't already provided (e.g. a search term
      // carried in via defaultName); never clobber manual input.
      const suggestedName = outcome.suggestedName;
      if (suggestedName) {
        setName((prev: string) => (prev.trim() ? prev : suggestedName));
      }
      const category = outcome.category;
      if (category) {
        setCategoryInput((prev: string) => (prev.trim() ? prev : category));
      }
      setRecognizedTags(outcome.tags);
    } else if (outcome.kind === 'rate_limited') {
      // Product requirement: show a brief "slow down" note, do not auto-retry.
      setRateLimited(true);
    }
    // unrecognized / failed / timeout: nothing to prefill — the manual form
    // simply opens so the user can continue.
  }

  async function runRecognition(uri: string) {
    if (recognizingRef.current) return; // guard against duplicate rapid-fire calls
    recognizingRef.current = true;
    setRateLimited(false);
    setPhase('recognizing');
    const controller = new AbortController();
    recognizeAbortRef.current = controller;
    try {
      const outcome = await recognize(uri, { signal: controller.signal });
      applyRecognition(outcome);
    } finally {
      recognizeAbortRef.current = null;
      recognizingRef.current = false;
      setPhase('form');
    }
  }

  // Routes a freshly captured/picked photo. During the capture phase this kicks
  // off recognition; once in the form, changing the photo must NOT re-recognize.
  function handlePhotoAcquired(uri: string) {
    setPhotoUri(uri);
    if (phase === 'capture') {
      runRecognition(uri);
    }
  }

  function skipRecognition() {
    recognizeAbortRef.current?.abort();
  }

  function startManualEntry() {
    setPhase('form');
  }

  usePendingNewPlace((place) => {
    setSelectedPlace(place);
    setPlacePicker(false);
  });

  async function pickFromLibrary() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) handlePhotoAcquired(result.assets[0].uri);
  }

  function takePhoto() {
    router.push({ pathname: '/camera', params: { requestId: cameraRequestId } });
  }

  function handleSave() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('Enter an item name');
      return;
    }
    setNameError('');
    if (!photoUri) {
      Alert.alert(
        'No photo added',
        'A photo makes the item easier to recognise later. Continue without one?',
        [
          { text: 'Add photo', style: 'cancel' },
          { text: 'Continue anyway', onPress: doSave },
        ],
      );
      return;
    }
    doSave();
  }

  async function doSave() {
    setSaving(true);
    try {
      let savedPhotoUri: string | undefined;
      if (photoUri) {
        const destDir = `${FileSystem.documentDirectory}items/`;
        await FileSystem.makeDirectoryAsync(destDir, { intermediates: true });
        const filename = `${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`;
        const destPath = `${destDir}${filename}`;
        await FileSystem.copyAsync({ from: photoUri, to: destPath });
        savedPhotoUri = destPath;
      }

      let finalCategoryId: string | undefined;
      let finalCategoryName: string | undefined;
      if (selectedCategory) {
        finalCategoryId = selectedCategory.id;
        finalCategoryName = selectedCategory.name;
        await touchCategory(selectedCategory.id);
      } else if (categoryInput.trim()) {
        const cat = await createOrGetCategory(categoryInput.trim());
        finalCategoryId = cat.id;
        finalCategoryName = cat.name;
        await touchCategory(cat.id);
      }

      const item = await createItem({
        name: name.trim(),
        photoUri: savedPhotoUri,
        categoryId: finalCategoryId,
        categoryName: finalCategoryName,
        notes: notes.trim() || undefined,
        tags: recognizedTags.length > 0 ? recognizedTags : undefined,
      });

      if (selectedPlace) {
        await createPlacement(item.id, selectedPlace.id);
        await updatePlaceTimestamp(selectedPlace.id);
      } else {
        await take(item.id, null);
      }

      await refresh();

      // Fire-and-forget recommendation fetch. Deliberately not awaited: the add
      // flow's success and navigation must never depend on it. On failure,
      // timeout, or empty results the tray simply never appears.
      if (recommendationsEnabled) {
        void requestRecommendations(item.id, {
          itemName: item.name,
          category: finalCategoryName,
          tags: recognizedTags.length > 0 ? recognizedTags : undefined,
        });
      }

      setPendingToast('Item saved');
      router.back();
    } finally {
      setSaving(false);
    }
  }

  if (phase === 'capture') {
    return (
      <View style={styles.captureScreen}>
        <View style={styles.captureContent}>
          <NoPhotoPlaceholder size={120} />
          <Text style={styles.captureTitle}>Add a photo</Text>
          <Text style={styles.captureSubtitle}>
            Snap or pick a photo and we&apos;ll try to identify the item for you.
          </Text>
          <View style={styles.captureButtons}>
            <Button label="Take photo" onPress={takePhoto} />
            <Button label="Choose from library" onPress={pickFromLibrary} variant="secondary" />
          </View>
        </View>
        <View style={styles.captureFooter}>
          <Button label="Enter details manually" onPress={startManualEntry} variant="ghost" />
          <Button label="Cancel" onPress={() => router.back()} variant="ghost" />
        </View>
      </View>
    );
  }

  if (phase === 'recognizing') {
    return (
      <View style={styles.captureScreen}>
        <View style={styles.captureContent}>
          {photoUri ? <Image source={{ uri: photoUri }} style={styles.recognizingPhoto} /> : null}
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={styles.captureTitle}>Identifying…</Text>
          <Text style={styles.captureSubtitle}>This only takes a moment.</Text>
        </View>
        <View style={styles.captureFooter}>
          <Button label="Skip and enter manually" onPress={skipRecognition} variant="ghost" />
        </View>
      </View>
    );
  }

  return (
    <FormShell>
      {rateLimited ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Recognition is busy right now — please fill in the details manually.
          </Text>
        </View>
      ) : null}

      {/* Photo */}
      <View style={styles.photoSection}>
        {photoUri ? (
          <TouchableOpacity style={styles.photoWrapper} onPress={pickFromLibrary}>
            <Image source={{ uri: photoUri }} style={styles.photo} />
            <Text style={styles.changePhotoText}>Tap to change</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.photoEmpty}>
            <NoPhotoPlaceholder size={100} />
            <View style={styles.photoButtons}>
              <TouchableOpacity style={styles.photoBtn} onPress={takePhoto}>
                <Text style={styles.photoBtnText}>Take photo</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.photoBtn} onPress={pickFromLibrary}>
                <Text style={styles.photoBtnText}>Choose photo</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {/* Name */}
      <Field label="Item name" required error={nameError}>
        <TextInput
          style={[styles.input, nameError ? styles.inputError : null]}
          placeholder="e.g. Drill"
          placeholderTextColor={colors.textTertiary}
          value={name}
          onChangeText={(t) => {
            setName(t);
            if (nameError) setNameError('');
          }}
          autoCapitalize="words"
          autoFocus={!defaultName}
        />
      </Field>

      {/* Save location */}
      <Field label="Save location">
        <TouchableOpacity
          style={styles.placeSelector}
          onPress={() => setPlacePicker(true)}
          activeOpacity={0.7}
        >
          <Text
            style={selectedPlace ? styles.placeSelectorValue : styles.placeSelectorPlaceholder}
          >
            {selectedPlace ? selectedPlace.name : 'Not set'}
          </Text>
        </TouchableOpacity>
      </Field>

      {/* Category */}
      <Field label="Category">
        <InlineCombobox
          value={categoryInput}
          onChangeText={(text) => {
            setCategoryInput(text);
            setSelectedCategory(null);
          }}
          suggestions={categorySuggestions}
          hasExactMatch={categoryExactMatch}
          onSelect={(cat) => {
            setSelectedCategory(cat);
            setCategoryInput(cat.name);
          }}
          onCreate={(name) => {
            createOrGetCategory(name).then((cat) => {
              setSelectedCategory(cat);
              setCategoryInput(cat.name);
              refresh();
            });
          }}
          selectedCategory={selectedCategory}
          onClearSelection={() => {
            setSelectedCategory(null);
            setCategoryInput('');
          }}
        />
      </Field>

      {/* Notes */}
      <Field label="Notes">
        <TextInput
          style={[styles.input, styles.notesInput]}
          placeholder="Any extra details…"
          placeholderTextColor={colors.textTertiary}
          value={notes}
          onChangeText={setNotes}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />
      </Field>

      {/* CTA */}
      <View style={styles.cta}>
        <Button label="Save item" onPress={handleSave} loading={saving} />
        <Button label="Cancel" onPress={() => router.back()} variant="ghost" />
      </View>

      {placePicker ? (
        <PlacePicker
          places={places}
          onSelect={(place) => {
            setSelectedPlace(place);
            setPlacePicker(false);
          }}
          onDismiss={() => setPlacePicker(false)}
          autoFocusSearch
          allowCreate
        />
      ) : null}
    </FormShell>
  );
}

const styles = StyleSheet.create({
  captureScreen: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    justifyContent: 'space-between',
  },
  captureContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  captureTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  captureSubtitle: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  captureButtons: {
    alignSelf: 'stretch',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  captureFooter: {
    gap: spacing.xs,
  },
  recognizingPhoto: {
    width: 140,
    height: 140,
    borderRadius: radius.md,
    resizeMode: 'cover',
    marginBottom: spacing.sm,
  },
  notice: {
    backgroundColor: colors.accentLight,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  noticeText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  photoSection: {
    alignItems: 'center',
  },
  photoWrapper: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  photo: {
    width: 120,
    height: 120,
    borderRadius: radius.md,
    resizeMode: 'cover',
  },
  changePhotoText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  photoEmpty: {
    alignItems: 'center',
    gap: spacing.md,
  },
  photoButtons: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  photoBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  photoBtnText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    ...typography.body,
    color: colors.textPrimary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  inputError: {
    borderColor: '#D32F2F',
  },
  notesInput: {
    minHeight: 80,
  },
  placeSelector: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  placeSelectorValue: {
    ...typography.body,
    color: colors.textPrimary,
  },
  placeSelectorPlaceholder: {
    ...typography.body,
    color: colors.textTertiary,
  },
  cta: {
    gap: spacing.sm,
  },
});
