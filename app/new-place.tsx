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
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { usePendingPhoto } from '../src/stores/pendingPhoto';
import { setPendingNewPlace } from '../src/stores/pendingPlace';
import { createPlace, setPlaceParent } from '../src/repositories/places';
import { useDataStore } from '../src/stores/useDataStore';
import { useAddFlow } from '../src/stores/useAddFlow';
import { setPendingToast } from '../src/stores/pendingToast';
import { Button } from '../src/ui/Button';
import { NoPhotoPlaceholder } from '../src/ui/NoPhotoPlaceholder';
import { EntityCard } from '../src/ui/EntityCard';
import { PlaceSuggestionsPanel } from '../src/ui/InlinePlacePicker';
import { FormShell, Field } from '../src/ui/FormShell';
import { DuplicateWarningCard } from '../src/ui/DuplicateWarningCard';
import { findLikelyDuplicatePlace } from '../src/repositories/duplicates';
import { colors, spacing, radius, typography } from '../src/theme/tokens';

export default function NewPlaceScreen() {
  const rawParams = useLocalSearchParams<{
    defaultName?: string;
    parentId?: string;
    parentName?: string;
    signalCreate?: string;
  }>();

  function param(v: string | string[] | undefined): string | undefined {
    return Array.isArray(v) ? v[0] : v;
  }

  const defaultName = param(rawParams.defaultName);
  const lockedParentId = param(rawParams.parentId);
  const lockedParentName = param(rawParams.parentName);
  const signalCreate = param(rawParams.signalCreate) === '1';

  const { places, refresh } = useDataStore();
  const addFlow = useAddFlow();

  const cameraRequestId = useRef(`camera-${Date.now()}-${Math.random().toString(36).slice(2)}`).current;
  const pendingPhotoRequestId = usePendingPhoto((s) => s.requestId);
  const pendingPhotoUri = usePendingPhoto((s) => s.uri);
  const clearPendingPhoto = usePendingPhoto((s) => s.clear);

  const [name, setName] = useState(defaultName ?? '');
  const [nameError, setNameError] = useState('');
  const [parentPlace, setParentPlace] = useState<{ id: string; name: string } | null>(
    lockedParentId ? { id: lockedParentId, name: lockedParentName ?? '' } : null,
  );
  const [notes, setNotes] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [parentPicker, setParentPicker] = useState(false);
  const [bypassDuplicate, setBypassDuplicate] = useState(false);
  const [selectedExistingPlace, setSelectedExistingPlace] = useState<{ id: string; name: string } | null>(null);

  const recentPlaces = [...places].sort((a, b) => b.updatedAt - a.updatedAt);

  const duplicateWarnings = React.useMemo(() => {
    if (bypassDuplicate || name.trim().length < 2) return [];
    return findLikelyDuplicatePlace(name.trim(), parentPlace?.id, places);
  }, [bypassDuplicate, name, parentPlace, places]);

  useEffect(() => {
    if (pendingPhotoRequestId === cameraRequestId && pendingPhotoUri) {
      setPhotoUri(pendingPhotoUri);
      clearPendingPhoto();
    }
  }, [pendingPhotoRequestId, pendingPhotoUri]); // eslint-disable-line react-hooks/exhaustive-deps

  async function pickFromLibrary() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) setPhotoUri(result.assets[0].uri);
  }

  function takePhoto() {
    router.push({ pathname: '/camera', params: { requestId: cameraRequestId } });
  }

  async function handleUseExisting() {
    if (!selectedExistingPlace) return;
    // Inner-place flow: attach the selected existing place as a child of the locked parent.
    if (lockedParentId) {
      try {
        const placesById = new Map(places.map((p) => [p.id, p]));
        const result = await setPlaceParent(selectedExistingPlace.id, lockedParentId, placesById);
        if (result === 'already-child') {
          setPendingToast('This place is already inside this parent');
        } else if (result === 'cycle') {
          setPendingToast("Couldn't add this place. Try again.");
        } else {
          setPendingToast('Inner place added');
        }
        await refresh();
      } catch {
        setPendingToast("Couldn't add this place. Try again.");
      }
      router.back();
      return;
    }
    if (addFlow.intent?.origin === 'home-items' || addFlow.intent?.origin === 'place-detail-save-item' || addFlow.intent?.origin === 'item-detail') {
      addFlow.setSelectedPlace({ id: selectedExistingPlace.id, name: selectedExistingPlace.name });
    }
    router.back();
  }

  function handleSave() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('Enter a place name');
      return;
    }
    setNameError('');
    if (!photoUri) {
      Alert.alert(
        'No photo added',
        'A photo makes the place easier to recognise later. Continue without one?',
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
        const destDir = `${FileSystem.documentDirectory}places/`;
        await FileSystem.makeDirectoryAsync(destDir, { intermediates: true });
        const filename = `${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`;
        const destPath = `${destDir}${filename}`;
        await FileSystem.copyAsync({ from: photoUri, to: destPath });
        savedPhotoUri = destPath;
      }

      const place = await createPlace({
        name: name.trim(),
        notes: notes.trim() || undefined,
        photoUri: savedPhotoUri,
        parentPlaceId: parentPlace?.id,
      });

      await refresh();
      setPendingToast('Place saved');

      // If we came from Quick Save flow, pass the new place back via addFlow
      if (addFlow.intent?.origin === 'home-items' || addFlow.intent?.origin === 'place-detail-save-item' || addFlow.intent?.origin === 'item-detail') {
        addFlow.setSelectedPlace({ id: place.id, name: place.name });
      }

      // Signal back to a PlacePicker caller only if this flow was launched
      // from the picker's "Create place" row (signalCreate=1). Without the
      // flag, the signal would leak into unrelated Add-inner-place flows.
      if (signalCreate) {
        setPendingNewPlace({ id: place.id, name: place.name });
      }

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

      {/* Locked parent row */}
      {lockedParentId ? (
        <View style={styles.parentRow}>
          <Text style={styles.parentLabel}>Parent place</Text>
          <Text style={styles.parentValue}>{lockedParentName}</Text>
        </View>
      ) : null}

      {/* Place name — also acts as existing-place search in inner-place flow */}
      <Field label="Place name" required error={nameError}>
        <TextInput
          style={[styles.input, nameError ? styles.inputError : null]}
          placeholder="e.g. Kitchen drawer"
          placeholderTextColor={colors.textTertiary}
          value={name}
          onChangeText={(t) => {
            setName(t);
            setBypassDuplicate(false);
            if (nameError) setNameError('');
            if (selectedExistingPlace && t !== selectedExistingPlace.name) {
              setSelectedExistingPlace(null);
            }
          }}
          autoCapitalize="words"
          autoFocus
        />
        {lockedParentId && !selectedExistingPlace ? (
          <PlaceSuggestionsPanel
            places={places}
            query={name}
            excludePlaceId={lockedParentId}
            onSelect={(p) => {
              setSelectedExistingPlace(p);
              setName(p.name);
            }}
          />
        ) : null}
        {selectedExistingPlace ? (
          <Text style={styles.selectedHint}>
            Using existing place. Edit the name to create a new one instead.
          </Text>
        ) : null}
      </Field>

      {/* Parent place picker — only shown when not locked by param */}
      {!lockedParentId ? (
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
      ) : null}

      {/* Notes */}
      <Field label="Notes">
        <TextInput
          style={[styles.input, styles.notesInput, selectedExistingPlace && styles.inputDisabled]}
          placeholder="Any extra details…"
          placeholderTextColor={colors.textTertiary}
          value={notes}
          onChangeText={setNotes}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          editable={!selectedExistingPlace}
        />
      </Field>

      {/* Duplicate warning */}
      {duplicateWarnings.length > 0 ? (
        <DuplicateWarningCard
          matches={duplicateWarnings}
          onUseExisting={(place) => {
            // If in a quick-save flow, select this existing place
            addFlow.setSelectedPlace({ id: place.id, name: place.name });
            router.back();
          }}
          onCreateAnyway={() => setBypassDuplicate(true)}
        />
      ) : null}

      {/* CTA */}
      <View style={styles.cta}>
        {selectedExistingPlace ? (
          <Button label="Use selected place" onPress={handleUseExisting} />
        ) : (
          <Button label="Add place" onPress={handleSave} loading={saving} />
        )}
        <Button label="Cancel" onPress={() => router.back()} variant="ghost" />
      </View>

      {/* Parent place picker modal — only when not locked */}
      {!lockedParentId ? (
        <Modal visible={parentPicker} transparent animationType="slide">
          <Pressable style={styles.modalOverlay} onPress={() => setParentPicker(false)}>
            <Pressable style={styles.modalSheet}>
              <Text style={styles.modalTitle}>Choose parent place</Text>
              {recentPlaces.length === 0 ? (
                <Text style={styles.noPlacesText}>No other places yet.</Text>
              ) : (
                <FlatList
                  data={recentPlaces}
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
                  renderItem={({ item: place }) => (
                    <EntityCard
                      title={place.name}
                      subtitle={place.room}
                      photoUri={place.photoUri}
                      onPress={() => {
                        setParentPlace({ id: place.id, name: place.name });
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
  parentRow: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
  },
  parentLabel: {
    ...typography.label,
    color: colors.textSecondary,
  },
  parentValue: {
    ...typography.body,
    color: colors.textPrimary,
  },
  selectedHint: {
    ...typography.caption,
    color: colors.accent,
    marginTop: spacing.xs,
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
  inputDisabled: {
    backgroundColor: colors.surfaceElevated,
    color: colors.textTertiary,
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
