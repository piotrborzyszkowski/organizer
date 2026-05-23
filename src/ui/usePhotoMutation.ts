import { useRef, useState, useEffect } from 'react';
import { Alert, Linking } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { usePendingPhoto } from '../stores/pendingPhoto';

type EntityKind = 'items' | 'places';

interface UsePhotoMutationOptions {
  entityKind: EntityKind;
  /** Persists the new URI and refreshes the detail screen. */
  onPhotoChanged: (newUri: string | null) => Promise<void> | void;
}

interface UsePhotoMutationResult {
  busy: boolean;
  takePhoto: () => void;
  chooseFromDevice: () => Promise<void>;
  removePhoto: () => Promise<void>;
}

/**
 * Centralises camera/library permission flows, file persistence under
 * documentDirectory/<entityKind>/, and the post-capture handoff via the
 * pending-photo store. Use one instance per detail screen and wire its
 * handlers into PhotoActionSheet.
 */
export function usePhotoMutation({
  entityKind,
  onPhotoChanged,
}: UsePhotoMutationOptions): UsePhotoMutationResult {
  const [busy, setBusy] = useState(false);
  const cameraRequestId = useRef(
    `photo-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  ).current;
  const pendingPhotoRequestId = usePendingPhoto((s) => s.requestId);
  const pendingPhotoUri = usePendingPhoto((s) => s.uri);
  const clearPendingPhoto = usePendingPhoto((s) => s.clear);

  // Receive the cropped capture from the camera screen.
  useEffect(() => {
    if (pendingPhotoRequestId === cameraRequestId && pendingPhotoUri) {
      persistAndCommit(pendingPhotoUri);
      clearPendingPhoto();
    }
  }, [pendingPhotoRequestId, pendingPhotoUri]); // eslint-disable-line react-hooks/exhaustive-deps

  async function persistAndCommit(srcUri: string) {
    setBusy(true);
    try {
      const destDir = `${FileSystem.documentDirectory}${entityKind}/`;
      await FileSystem.makeDirectoryAsync(destDir, { intermediates: true });
      const filename = `${Date.now()}_${Math.random().toString(36).slice(2)}.jpg`;
      const destPath = `${destDir}${filename}`;
      await FileSystem.copyAsync({ from: srcUri, to: destPath });
      await onPhotoChanged(destPath);
    } catch {
      Alert.alert("Couldn't update photo. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function takePhoto() {
    router.push({ pathname: '/camera', params: { requestId: cameraRequestId } });
  }

  async function chooseFromDevice() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') {
      if (!perm.canAskAgain) {
        Alert.alert(
          'Allow photo access to choose an image.',
          undefined,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ],
        );
      } else {
        Alert.alert('Allow photo access to choose an image.');
      }
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) {
      await persistAndCommit(result.assets[0].uri);
    }
  }

  async function removePhoto() {
    setBusy(true);
    try {
      await onPhotoChanged(null);
    } catch {
      Alert.alert("Couldn't update photo. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return { busy, takePhoto, chooseFromDevice, removePhoto };
}
