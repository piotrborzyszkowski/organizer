import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PhotoActionSheet } from './PhotoActionSheet';
import { FullScreenPhotoPreview } from './FullScreenPhotoPreview';
import { colors, spacing, radius, typography } from '../theme/tokens';

interface EditablePhotoSectionProps {
  photoUri: string | null | undefined;
  editable: boolean;
  /** Show a loading indicator over photo controls and disable taps that initiate edits. */
  busy?: boolean;
  /** Called when the user chose "Take photo" in the action sheet. Required if editable. */
  onTakePhoto?: () => void;
  /** Called when the user chose "Choose from library". Required if editable. */
  onChooseFromLibrary?: () => void;
  /** Called when the user chose "Remove photo". Required if editable. */
  onRemove?: () => void;
  /** Height of the displayed photo card. Defaults to 200. */
  photoHeight?: number;
}

export function EditablePhotoSection({
  photoUri,
  editable,
  busy = false,
  onTakePhoto,
  onChooseFromLibrary,
  onRemove,
  photoHeight = 200,
}: EditablePhotoSectionProps) {
  const [sheetVisible, setSheetVisible] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);

  const hasPhoto = !!photoUri;

  function openSheet() {
    if (!editable || busy) return;
    setSheetVisible(true);
  }

  function openPreview() {
    if (!hasPhoto) return;
    setPreviewVisible(true);
  }

  function handleChangeFromPreview() {
    setPreviewVisible(false);
    setTimeout(() => setSheetVisible(true), 50);
  }

  return (
    <View style={styles.section}>
      {hasPhoto ? (
        <>
          <TouchableOpacity
            onPress={openPreview}
            activeOpacity={0.9}
            accessibilityLabel="Open photo preview"
            accessibilityRole="imagebutton"
            style={[styles.photoCard, { height: photoHeight }]}
            disabled={busy}
          >
            <Image source={{ uri: photoUri! }} style={styles.photo} />
            {busy ? (
              <View style={styles.busyOverlay}>
                <ActivityIndicator color={colors.white} />
              </View>
            ) : null}
          </TouchableOpacity>
          {editable ? (
            <TouchableOpacity
              style={styles.changeBtn}
              onPress={openSheet}
              disabled={busy}
              accessibilityLabel="Change photo"
              accessibilityRole="button"
            >
              <Text style={styles.changeBtnText}>Change photo</Text>
            </TouchableOpacity>
          ) : null}
        </>
      ) : editable ? (
        <TouchableOpacity
          style={[styles.placeholder, { height: photoHeight }]}
          onPress={openSheet}
          disabled={busy}
          accessibilityLabel="Add photo"
          accessibilityRole="button"
          accessibilityHint="Take a new photo or choose one from your library"
        >
          <Ionicons name="image-outline" size={40} color={colors.textTertiary} />
          <Text style={styles.placeholderTitle}>Add photo</Text>
          <Text style={styles.placeholderHelper}>
            Take a new photo or choose one from your library
          </Text>
          {busy ? (
            <View style={styles.busyOverlay}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : null}
        </TouchableOpacity>
      ) : (
        <View style={[styles.placeholderReadOnly, { height: photoHeight }]}>
          <Ionicons name="image-outline" size={40} color={colors.border} />
        </View>
      )}

      <PhotoActionSheet
        visible={sheetVisible}
        hasPhoto={hasPhoto}
        onTakePhoto={() => onTakePhoto?.()}
        onChooseFromLibrary={() => onChooseFromLibrary?.()}
        onRemove={hasPhoto && onRemove ? () => onRemove() : undefined}
        onDismiss={() => setSheetVisible(false)}
      />

      <FullScreenPhotoPreview
        visible={previewVisible}
        uri={photoUri ?? null}
        onDismiss={() => setPreviewVisible(false)}
        editable={editable}
        onChange={editable ? handleChangeFromPreview : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
  },
  photoCard: {
    width: '100%',
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  photo: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  changeBtn: {
    alignSelf: 'center',
    minHeight: 44,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changeBtnText: {
    ...typography.label,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  placeholder: {
    width: '100%',
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    borderStyle: 'dashed',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.xs,
  },
  placeholderTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  placeholderHelper: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  placeholderReadOnly: {
    width: '100%',
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  busyOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
});
