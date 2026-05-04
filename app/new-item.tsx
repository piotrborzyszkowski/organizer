import React, { useState } from 'react';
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
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { router } from 'expo-router';
import { createItem } from '../src/repositories/items';
import { createPlacement } from '../src/repositories/placements';
import { updatePlaceTimestamp } from '../src/repositories/places';
import { useDataStore } from '../src/stores/useDataStore';
import { setPendingToast } from '../src/stores/pendingToast';
import { Button } from '../src/ui/Button';
import { NoPhotoPlaceholder } from '../src/ui/NoPhotoPlaceholder';
import { EntityCard } from '../src/ui/EntityCard';
import { FormShell, Field } from '../src/ui/FormShell';
import { colors, spacing, radius, typography } from '../src/theme/tokens';

export default function NewItemScreen() {
  const { places, refresh } = useDataStore();

  const [name, setName] = useState('');
  const [nameError, setNameError] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<{ id: string; name: string } | null>(null);
  const [category, setCategory] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [placePicker, setPlacePicker] = useState(false);

  const recentPlaces = [...places].sort((a, b) => b.updatedAt - a.updatedAt);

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

  async function takePhoto() {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Camera access denied', 'Allow camera access in Settings to take a photo.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
      if (!result.canceled && result.assets[0]) setPhotoUri(result.assets[0].uri);
    } catch {
      Alert.alert('Camera unavailable', 'Could not access the camera on this device.');
    }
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

      const item = await createItem({
        name: name.trim(),
        photoUri: savedPhotoUri,
        category: category.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      if (selectedPlace) {
        await createPlacement(item.id, selectedPlace.id);
        await updatePlaceTimestamp(selectedPlace.id);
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
          placeholder="e.g. Blue umbrella"
          placeholderTextColor={colors.textTertiary}
          value={name}
          onChangeText={(t) => {
            setName(t);
            if (nameError) setNameError('');
          }}
          autoCapitalize="words"
          autoFocus
        />
      </Field>

      {/* Place */}
      <Field label="Place">
        <TouchableOpacity
          style={styles.placeSelector}
          onPress={() => setPlacePicker(true)}
          activeOpacity={0.7}
        >
          <Text
            style={selectedPlace ? styles.placeSelectorValue : styles.placeSelectorPlaceholder}
          >
            {selectedPlace ? selectedPlace.name : 'Choose a place (optional)'}
          </Text>
        </TouchableOpacity>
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
        <Button label="Add item" onPress={handleSave} loading={saving} />
        <Button label="Cancel" onPress={() => router.back()} variant="ghost" />
      </View>

      {/* Place picker modal */}
      <Modal visible={placePicker} transparent animationType="slide">
        <Pressable style={styles.modalOverlay} onPress={() => setPlacePicker(false)}>
          <Pressable style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Choose a place</Text>
            {recentPlaces.length === 0 ? (
              <Text style={styles.noPlacesText}>No places yet. Create one first.</Text>
            ) : (
              <FlatList
                data={recentPlaces}
                keyExtractor={(p) => p.id}
                renderItem={({ item: place }) => (
                  <EntityCard
                    title={place.name}
                    subtitle={place.room}
                    photoUri={place.photoUri}
                    onPress={() => {
                      setSelectedPlace({ id: place.id, name: place.name });
                      setPlacePicker(false);
                    }}
                  />
                )}
                style={styles.placeList}
              />
            )}
            <Button label="Cancel" onPress={() => setPlacePicker(false)} variant="ghost" />
          </Pressable>
        </Pressable>
      </Modal>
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
});
