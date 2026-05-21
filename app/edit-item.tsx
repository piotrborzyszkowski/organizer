import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { usePendingPhoto } from '../src/stores/pendingPhoto';
import { updateItem } from '../src/repositories/items';
import { useDataStore } from '../src/stores/useDataStore';
import { Button } from '../src/ui/Button';
import { NoPhotoPlaceholder } from '../src/ui/NoPhotoPlaceholder';
import { FormShell, Field } from '../src/ui/FormShell';
import { ConfirmationModal } from '../src/ui/ChoiceModal';
import { colors, spacing, radius, typography } from '../src/theme/tokens';

export default function EditItemScreen() {
  const rawParams = useLocalSearchParams<{ id?: string }>();
  const itemId = Array.isArray(rawParams.id) ? rawParams.id[0] : rawParams.id;

  const { items, refresh } = useDataStore();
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
  const [photoDeleteConfirm, setPhotoDeleteConfirm] = useState(false);
  const [category, setCategory] = useState(item?.category ?? '');
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [saving, setSaving] = useState(false);

  if (!item) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFoundText}>Item not found</Text>
      </View>
    );
  }

  async function pickFromLibrary() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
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

  function handleConfirmDeletePhoto() {
    setPhotoDeleteConfirm(false);
    maybeStashCurrentForDelete();
    setPhotoUri(null);
    setPhotoChanged(true);
  }

  useEffect(() => {
    if (pendingPhotoRequestId === cameraRequestId && pendingPhotoUri) {
      if (photoUri && photoUri === item?.photoUri) {
        setPendingPhotoDeletes((prev) => (prev.includes(photoUri) ? prev : [...prev, photoUri]));
      }
      setPhotoUri(pendingPhotoUri);
      setPhotoChanged(true);
      clearPendingPhoto();
    }
  }, [pendingPhotoRequestId, pendingPhotoUri]);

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

      await updateItem(item!.id, {
        name: trimmedName,
        photoUri: savedPhotoUri,
        category: category.trim() || undefined,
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
      <View style={styles.photoSection}>
        {photoUri ? (
          <View style={styles.photoWrapper}>
            <TouchableOpacity onPress={pickFromLibrary} activeOpacity={0.85}>
              <Image source={{ uri: photoUri }} style={styles.photo} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.photoDeleteBtn}
              onPress={() => setPhotoDeleteConfirm(true)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Delete photo"
            >
              <Ionicons name="trash-outline" size={16} color={colors.white} />
            </TouchableOpacity>
            <Text style={styles.changePhotoText}>Tap to change</Text>
          </View>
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
        <TextInput
          style={styles.input}
          placeholder="e.g. Electronics, Tools…"
          placeholderTextColor={colors.textTertiary}
          value={category}
          onChangeText={setCategory}
          autoCapitalize="words"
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

      <ConfirmationModal
        visible={photoDeleteConfirm}
        title="Delete photo?"
        body="This photo will be permanently removed."
        primaryLabel="Delete photo"
        primaryVariant="destructive"
        onPrimary={handleConfirmDeletePhoto}
        onSecondary={() => setPhotoDeleteConfirm(false)}
      />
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
  photoSection: {
    alignItems: 'center',
  },
  photoWrapper: {
    alignItems: 'center',
    gap: spacing.xs,
    position: 'relative',
  },
  photo: {
    width: 120,
    height: 120,
    borderRadius: radius.md,
    resizeMode: 'cover',
  },
  photoDeleteBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: colors.destructive,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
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
  cta: {
    gap: spacing.sm,
  },
});
