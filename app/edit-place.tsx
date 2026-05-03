import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { updatePlace } from '../src/repositories/places';
import { useDataStore } from '../src/stores/useDataStore';
import { Button } from '../src/ui/Button';
import { colors, spacing, radius, typography } from '../src/theme/tokens';

export default function EditPlaceScreen() {
  const rawParams = useLocalSearchParams<{ id?: string }>();
  const placeId = Array.isArray(rawParams.id) ? rawParams.id[0] : rawParams.id;

  const { places, refresh } = useDataStore();
  const place = places.find((p) => p.id === placeId);

  const [name, setName] = useState(place?.name ?? '');
  const [room, setRoom] = useState(place?.room ?? '');
  const [notes, setNotes] = useState(place?.notes ?? '');
  const [photoUri, setPhotoUri] = useState<string | null>(place?.photoUri ?? null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [saving, setSaving] = useState(false);

  const canSave = name.trim().length > 0;

  if (!place) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFoundText}>Place not found</Text>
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
      setPhotoUri(result.assets[0].uri);
      setPhotoChanged(true);
    }
  }

  async function takePhoto() {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') return;
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
      setPhotoChanged(true);
    }
  }

  async function handleSave() {
    if (!canSave) return;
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

      await updatePlace(place.id, {
        name: name.trim(),
        room: room.trim() || undefined,
        notes: notes.trim() || undefined,
        photoUri: savedPhotoUri,
      });

      await refresh();
      router.back();
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Photo picker */}
        <View style={styles.photoSection}>
          {photoUri ? (
            <TouchableOpacity onPress={pickFromLibrary} style={styles.photoWrapper}>
              <Image source={{ uri: photoUri }} style={styles.photo} />
              <Text style={styles.changePhotoText}>Tap to change</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.photoButtons}>
              <TouchableOpacity style={styles.photoBtn} onPress={takePhoto}>
                <Text style={styles.photoBtnText}>Take photo</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.photoBtn} onPress={pickFromLibrary}>
                <Text style={styles.photoBtnText}>Choose photo</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Form */}
        <View style={styles.form}>
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>
              Name <Text style={styles.required}>*</Text>
            </Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Kitchen drawer"
              placeholderTextColor={colors.textTertiary}
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Room</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Kitchen"
              placeholderTextColor={colors.textTertiary}
              value={room}
              onChangeText={setRoom}
              autoCapitalize="words"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Notes</Text>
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
          </View>
        </View>

        <View style={styles.cta}>
          <Button label="Save changes" onPress={handleSave} disabled={!canSave} loading={saving} />
          <Button label="Cancel" onPress={() => router.back()} variant="ghost" />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFoundText: {
    ...typography.body,
    color: colors.textTertiary,
  },
  scroll: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  photoSection: {
    alignItems: 'center',
  },
  photoWrapper: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  photo: {
    width: 160,
    height: 160,
    borderRadius: radius.md,
    resizeMode: 'cover',
  },
  changePhotoText: {
    ...typography.caption,
    color: colors.textSecondary,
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
  form: {
    gap: spacing.md,
  },
  field: {
    gap: spacing.xs,
  },
  fieldLabel: {
    ...typography.label,
    color: colors.textSecondary,
  },
  required: {
    color: colors.accent,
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
  notesInput: {
    minHeight: 80,
  },
  cta: {
    gap: spacing.sm,
  },
});
