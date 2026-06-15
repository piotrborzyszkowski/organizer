import React, { useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Text,
  Dimensions,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { usePendingPhoto } from '../src/stores/pendingPhoto';
import { colors } from '../src/theme/tokens';

const OVERLAY_MARGIN = 32;

export default function CameraScreen() {
  const router = useRouter();
  const rawParams = useLocalSearchParams<{ requestId?: string }>();
  const requestId = Array.isArray(rawParams.requestId)
    ? rawParams.requestId[0]
    : rawParams.requestId;

  const [permission, requestPermission] = useCameraPermissions();
  const [capturing, setCapturing] = useState(false);
  const cameraRef = useRef<CameraView>(null);
  const setPendingPhoto = usePendingPhoto((s) => s.set);

  const { width: screenW, height: screenH } = Dimensions.get('window');
  const cutoutSize = screenW - OVERLAY_MARGIN * 2;
  const cutoutTop = (screenH - cutoutSize) / 2;

  if (!permission) {
    return <View style={styles.bg} />;
  }

  if (!permission.granted) {
    return (
      <View style={[styles.bg, styles.center]}>
        <Text style={styles.permissionText}>Camera access is required to take photos.</Text>
        <TouchableOpacity style={styles.permissionButton} onPress={requestPermission}>
          <Text style={styles.permissionButtonText}>Allow camera</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.permissionDismiss} onPress={() => router.back()}>
          <Text style={styles.permissionDismissText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  async function handleCapture() {
    if (!cameraRef.current || capturing) return;
    setCapturing(true);
    try {
      // shutterSound: false suppresses the app-triggered capture sound. Visual
      // feedback (shutter animation + the ActivityIndicator below) stays intact.
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        skipProcessing: false,
        shutterSound: false,
      });
      if (!photo) throw new Error('No photo');
      const imgW = photo.width;
      const imgH = photo.height;

      // Cover-fit scale: image fills the entire screen preview
      const scale = Math.max(screenW / imgW, screenH / imgH);
      const visibleImgW = screenW / scale;
      const visibleImgH = screenH / scale;
      const offsetX = (imgW - visibleImgW) / 2;
      const offsetY = (imgH - visibleImgH) / 2;

      // Map overlay rect from screen px to image px
      const cropX = Math.max(0, Math.round(offsetX + (OVERLAY_MARGIN / scale)));
      const cropY = Math.max(0, Math.round(offsetY + (cutoutTop / scale)));
      const cropSize = Math.round(cutoutSize / scale);
      const safeCropSize = Math.min(cropSize, imgW - cropX, imgH - cropY);

      const cropped = await manipulateAsync(
        photo.uri,
        [{ crop: { originX: cropX, originY: cropY, width: safeCropSize, height: safeCropSize } }],
        { compress: 0.85, format: SaveFormat.JPEG },
      );

      if (requestId) {
        setPendingPhoto(requestId, cropped.uri);
      }
      router.back();
    } catch {
      Alert.alert('Capture failed', 'Could not take a photo. Please try again.');
      setCapturing(false);
    }
  }

  return (
    <View style={styles.container}>
      <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />

      {/* Overlay: dim areas outside the cutout */}
      <View style={[styles.dimBand, { height: cutoutTop }]} />
      <View style={[styles.dimRow, { top: cutoutTop, height: cutoutSize }]}>
        <View style={[styles.dimBand, { width: OVERLAY_MARGIN, height: cutoutSize }]} />
        <View style={styles.cutout} />
        <View style={[styles.dimBand, { width: OVERLAY_MARGIN, height: cutoutSize }]} />
      </View>
      <View style={[styles.dimBand, { flex: 1 }]} />

      {/* Cutout border */}
      <View
        style={[
          styles.cutoutBorder,
          {
            top: cutoutTop - 1,
            left: OVERLAY_MARGIN - 1,
            width: cutoutSize + 2,
            height: cutoutSize + 2,
          },
        ]}
        pointerEvents="none"
      />

      {/* Close button */}
      <TouchableOpacity style={styles.closeButton} onPress={() => router.back()}>
        <Text style={styles.closeIcon}>✕</Text>
      </TouchableOpacity>

      {/* Shutter */}
      <View style={styles.shutterRow}>
        {capturing ? (
          <ActivityIndicator size="large" color={colors.white} />
        ) : (
          <TouchableOpacity style={styles.shutterButton} onPress={handleCapture} activeOpacity={0.8}>
            <View style={styles.shutterInner} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: {
    flex: 1,
    backgroundColor: '#000',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: 32,
  },
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  dimBand: {
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  dimRow: {
    flexDirection: 'row',
    position: 'absolute',
    left: 0,
    right: 0,
  },
  cutout: {
    flex: 1,
  },
  cutoutBorder: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#fff',
    borderRadius: 2,
  },
  closeButton: {
    position: 'absolute',
    top: 52,
    left: 20,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIcon: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '600',
  },
  shutterRow: {
    position: 'absolute',
    bottom: 60,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  shutterButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#fff',
  },
  permissionText: {
    color: '#fff',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 8,
  },
  permissionButton: {
    backgroundColor: colors.accent,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  permissionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  permissionDismiss: {
    paddingHorizontal: 24,
    paddingVertical: 8,
  },
  permissionDismissText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 15,
  },
});
