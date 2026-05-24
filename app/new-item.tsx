import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { usePendingPhoto } from '../src/stores/pendingPhoto';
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
      setPhotoUri(pendingPhotoUri);
      clearPendingPhoto();
    }
  }, [pendingPhotoRequestId, pendingPhotoUri]); // eslint-disable-line react-hooks/exhaustive-deps

  usePendingNewPlace((place) => {
    setSelectedPlace(place);
    setPlacePicker(false);
  });

  async function pickFromLibrary() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) setPhotoUri(result.assets[0].uri);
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
      });

      if (selectedPlace) {
        await createPlacement(item.id, selectedPlace.id);
        await updatePlaceTimestamp(selectedPlace.id);
      } else {
        await take(item.id, null);
      }

      await refresh();
      setPendingToast('Item saved');
      router.back();
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormShell>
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
