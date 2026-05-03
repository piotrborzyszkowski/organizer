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
import { createPlace } from '../src/repositories/places';
import { useDataStore } from '../src/stores/useDataStore';
import { setPendingNewPlace } from '../src/stores/pendingPlace';
import { Button } from '../src/ui/Button';
import { colors, spacing, radius, typography } from '../src/theme/tokens';

export default function NewPlaceScreen() {
  const rawParams = useLocalSearchParams<{ defaultName?: string }>();
  const defaultName = Array.isArray(rawParams.defaultName)
    ? rawParams.defaultName[0]
    : rawParams.defaultName;
  const { refresh } = useDataStore();
  const [name, setName] = useState(defaultName ?? '');
  const [room, setRoom] = useState('');
  const [notes, setNotes] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canSave = name.trim().length > 0;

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
    }
  }

  async function handleSave() {
    if (!canSave) return;
    setSaving(true);
    try {
      let savedPhotoUri: string | undefined;
      if (photoUri) {
        const destDir = `${FileSystem.documentDirectory}places/`;
        await FileSystem.makeDirectoryAsync(destDir, { intermediates: true });
        const filename = `${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`;
        const destPath = `${destDir}${filename}`;
        await FileSystem.copyAsync({ from: photoUri, to: destPath });
        savedPhotoUri = destPath;
      }

      const place = await createPlace({
        name: name.trim(),
        room: room.trim() || undefined,
        notes: notes.trim() || undefined,
        photoUri: savedPhotoUri,
      });

      setPendingNewPlace({ id: place.id, name: place.name });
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
              autoFocus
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
          <Button label="Create place" onPress={handleSave} disabled={!canSave} loading={saving} />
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
