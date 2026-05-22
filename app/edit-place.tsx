import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Image,
  Modal,
  FlatList,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { usePendingPhoto } from '../src/stores/pendingPhoto';
import { updatePlace } from '../src/repositories/places';
import { useDataStore } from '../src/stores/useDataStore';
import { Button } from '../src/ui/Button';
import { NoPhotoPlaceholder } from '../src/ui/NoPhotoPlaceholder';
import { EntityCard } from '../src/ui/EntityCard';
import { FormShell, Field } from '../src/ui/FormShell';
import { ConfirmationModal } from '../src/ui/ChoiceModal';
import { colors, spacing, radius, typography } from '../src/theme/tokens';

export default function EditPlaceScreen() {
  const rawParams = useLocalSearchParams<{ id?: string }>();
  const placeId = Array.isArray(rawParams.id) ? rawParams.id[0] : rawParams.id;

  const { places, refresh } = useDataStore();
  const place = places.find((p) => p.id === placeId);

  const cameraRequestId = useRef(`camera-${Date.now()}-${Math.random().toString(36).slice(2)}`).current;
  const pendingPhotoRequestId = usePendingPhoto((s) => s.requestId);
  const pendingPhotoUri = usePendingPhoto((s) => s.uri);
  const clearPendingPhoto = usePendingPhoto((s) => s.clear);

  const initialParent = place?.parentPlaceId
    ? places.find((p) => p.id === place.parentPlaceId) ?? null
    : null;

  const [name, setName] = useState(place?.name ?? '');
  const [nameError, setNameError] = useState('');
  const [parentPlace, setParentPlace] = useState<{ id: string; name: string } | null>(
    initialParent ? { id: initialParent.id, name: initialParent.name } : null,
  );
  const [notes, setNotes] = useState(place?.notes ?? '');
  const [photoUri, setPhotoUri] = useState<string | null>(place?.photoUri ?? null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [pendingPhotoDeletes, setPendingPhotoDeletes] = useState<string[]>([]);
  const [photoDeleteConfirm, setPhotoDeleteConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [parentPicker, setParentPicker] = useState(false);

  useEffect(() => {
    if (pendingPhotoRequestId === cameraRequestId && pendingPhotoUri) {
      if (photoUri && photoUri === place?.photoUri) {
        setPendingPhotoDeletes((prev) => (prev.includes(photoUri) ? prev : [...prev, photoUri]));
      }
      setPhotoUri(pendingPhotoUri);
      setPhotoChanged(true);
      clearPendingPhoto();
    }
  }, [pendingPhotoRequestId, pendingPhotoUri]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!place) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFoundText}>Place not found</Text>
      </View>
    );
  }

  const otherPlaces = places.filter((p) => p.id !== place.id);
  const recentOtherPlaces = [...otherPlaces].sort((a, b) => b.updatedAt - a.updatedAt);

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
    if (photoUri && photoUri === place?.photoUri) {
      setPendingPhotoDeletes((prev) => (prev.includes(photoUri) ? prev : [...prev, photoUri]));
    }
  }

  function handleConfirmDeletePhoto() {
    setPhotoDeleteConfirm(false);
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
      setNameError('Enter a place name');
      return;
    }
    setNameError('');
    setSaving(true);
    try {
      let savedPhotoUri: string | undefined = photoUri ?? undefined;
      if (photoChanged && photoUri) {
        const destDir = `${FileSystem.documentDirectory}places/`;
        await FileSystem.makeDirectoryAsync(destDir, { intermediates: true });
        const filename = `${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`;
        const destPath = `${destDir}${filename}`;
        await FileSystem.copyAsync({ from: photoUri, to: destPath });
        savedPhotoUri = destPath;
      }

      await updatePlace(place!.id, {
        name: trimmedName,
        notes: notes.trim() || undefined,
        photoUri: savedPhotoUri,
        parentPlaceId: parentPlace?.id,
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

      {/* Place name */}
      <Field label="Place name" required error={nameError}>
        <TextInput
          style={[styles.input, nameError ? styles.inputError : null]}
          placeholder="e.g. Kitchen drawer"
          placeholderTextColor={colors.textTertiary}
          value={name}
          onChangeText={(t) => {
            setName(t);
            if (nameError) setNameError('');
          }}
          autoCapitalize="words"
        />
      </Field>

      {/* Parent place */}
      <Field label="Parent place">
        <TouchableOpacity
          style={styles.placeSelector}
          onPress={() => setParentPicker(true)}
          activeOpacity={0.7}
        >
          <Text
            style={parentPlace ? styles.placeSelectorValue : styles.placeSelectorPlaceholder}
          >
            {parentPlace ? parentPlace.name : 'None (optional)'}
          </Text>
        </TouchableOpacity>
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
        <Button label="Save changes" onPress={handleSave} loading={saving} />
        <Button label="Cancel" onPress={() => router.back()} variant="ghost" />
      </View>

      {/* Parent place picker modal */}
      <Modal visible={parentPicker} transparent animationType="slide">
        <Pressable style={styles.modalOverlay} onPress={() => setParentPicker(false)}>
          <Pressable style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Choose parent place</Text>
            {recentOtherPlaces.length === 0 ? (
              <Text style={styles.noPlacesText}>No other places available.</Text>
            ) : (
              <FlatList
                data={recentOtherPlaces}
                keyExtractor={(p) => p.id}
                ListHeaderComponent={
                  parentPlace ? (
                    <TouchableOpacity
                      style={styles.clearParent}
                      onPress={() => {
                        setParentPlace(null);
                        setParentPicker(false);
                      }}
                    >
                      <Text style={styles.clearParentText}>Clear (no parent)</Text>
                    </TouchableOpacity>
                  ) : null
                }
                renderItem={({ item: p }) => (
                  <EntityCard
                    title={p.name}
                    subtitle={p.room}
                    photoUri={p.photoUri}
                    onPress={() => {
                      setParentPlace({ id: p.id, name: p.name });
                      setParentPicker(false);
                    }}
                  />
                )}
                style={styles.placeList}
              />
            )}
            <Button label="Cancel" onPress={() => setParentPicker(false)} variant="ghost" />
          </Pressable>
        </Pressable>
      </Modal>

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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
    maxHeight: '70%',
  },
  modalTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  noPlacesText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  placeList: {
    flexGrow: 0,
  },
  clearParent: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.xs,
  },
  clearParentText: {
    ...typography.label,
    color: colors.textSecondary,
  },
});
