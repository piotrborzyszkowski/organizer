import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { usePendingPhoto } from '../src/stores/pendingPhoto';
import { updateItem } from '../src/repositories/items';
import {
  createOrGetCategory,
  touchCategory,
  rankCategoriesInMemory,
  hasExactCategoryMatch,
  type Category,
} from '../src/repositories/categories';
import { useDataStore } from '../src/stores/useDataStore';
import { Button } from '../src/ui/Button';
import { EditablePhotoSection } from '../src/ui/EditablePhotoSection';
import { InlineCombobox } from '../src/ui/InlineCombobox';
import { FormShell, Field } from '../src/ui/FormShell';
import { colors, spacing, radius, typography } from '../src/theme/tokens';

export default function EditItemScreen() {
  const rawParams = useLocalSearchParams<{ id?: string }>();
  const itemId = Array.isArray(rawParams.id) ? rawParams.id[0] : rawParams.id;

  const { items, categories, refresh } = useDataStore();
  const item = items.find((i) => i.id === itemId);

  const cameraRequestId = useRef(`camera-${Date.now()}-${Math.random().toString(36).slice(2)}`).current;
  const pendingPhotoRequestId = usePendingPhoto((s) => s.requestId);
  const pendingPhotoUri = usePendingPhoto((s) => s.uri);
  const clearPendingPhoto = usePendingPhoto((s) => s.clear);

  const [name, setName] = useState(item?.name ?? '');
  const [nameError, setNameError] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(item?.photoUri ?? null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [pendingPhotoDeletes, setPendingPhotoDeletes] = useState<string[]>([]);
  const [categoryInput, setCategoryInput] = useState(item?.category ?? '');
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(() => {
    if (item?.categoryId && item?.category) {
      return { id: item.categoryId, name: item.category, normalizedName: '', lastUsedAt: 0, createdAt: 0 };
    }
    return null;
  });
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [saving, setSaving] = useState(false);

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
      if (photoUri && photoUri === item?.photoUri) {
        setPendingPhotoDeletes((prev) => (prev.includes(photoUri) ? prev : [...prev, photoUri]));
      }
      setPhotoUri(pendingPhotoUri);
      setPhotoChanged(true);
      clearPendingPhoto();
    }
  }, [pendingPhotoRequestId, pendingPhotoUri]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFoundText}>Item not found</Text>
      </View>
    );
  }

  async function pickFromLibrary() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Allow photo access to choose an image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) {
      maybeStashCurrentForDelete();
      setPhotoUri(result.assets[0].uri);
      setPhotoChanged(true);
    }
  }

  function maybeStashCurrentForDelete() {
    if (photoUri && photoUri === item?.photoUri) {
      setPendingPhotoDeletes((prev) => (prev.includes(photoUri) ? prev : [...prev, photoUri]));
    }
  }

  function removePhoto() {
    maybeStashCurrentForDelete();
    setPhotoUri(null);
    setPhotoChanged(true);
  }

  function takePhoto() {
    router.push({ pathname: '/camera', params: { requestId: cameraRequestId } });
  }

  async function handleSave() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('Enter an item name');
      return;
    }
    setNameError('');
    setSaving(true);
    try {
      let savedPhotoUri: string | null = photoUri;
      if (photoChanged && photoUri) {
        const destDir = `${FileSystem.documentDirectory}items/`;
        await FileSystem.makeDirectoryAsync(destDir, { intermediates: true });
        const filename = `${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`;
        const destPath = `${destDir}${filename}`;
        await FileSystem.copyAsync({ from: photoUri, to: destPath });
        savedPhotoUri = destPath;
      }

      let finalCategoryId: string | undefined;
      if (selectedCategory) {
        finalCategoryId = selectedCategory.id;
        await touchCategory(selectedCategory.id);
      } else if (categoryInput.trim()) {
        const cat = await createOrGetCategory(categoryInput.trim());
        finalCategoryId = cat.id;
        await touchCategory(cat.id);
      }

      await updateItem(item!.id, {
        name: trimmedName,
        photoUri: savedPhotoUri,
        categoryId: finalCategoryId,
        notes: notes.trim() || undefined,
      });

      await Promise.all(
        pendingPhotoDeletes.map((uri) => FileSystem.deleteAsync(uri, { idempotent: true })),
      );

      await refresh();
      router.back();
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormShell>
      {/* Photo */}
      <EditablePhotoSection
        photoUri={photoUri}
        editable
        onTakePhoto={takePhoto}
        onChooseFromLibrary={pickFromLibrary}
        onRemove={removePhoto}
      />

      {/* Name */}
      <Field label="Item name" required error={nameError}>
        <TextInput
          style={[styles.input, nameError ? styles.inputError : null]}
          placeholder="e.g. Blue umbrella"
          placeholderTextColor={colors.textTertiary}
          value={name}
          onChangeText={(t) => {
            setName(t);
            if (nameError) setNameError('');
          }}
          autoCapitalize="words"
        />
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
        <Button label="Save" onPress={handleSave} loading={saving} />
        <Button label="Cancel" onPress={() => router.back()} variant="ghost" />
      </View>
    </FormShell>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFoundText: {
    ...typography.body,
    color: colors.textTertiary,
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
  cta: {
    gap: spacing.sm,
  },
});
