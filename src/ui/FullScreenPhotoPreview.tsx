import React, { useState } from 'react';
import {
  Modal,
  View,
  Image,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Text,
  Dimensions,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface FullScreenPhotoPreviewProps {
  visible: boolean;
  uri: string | null;
  onDismiss: () => void;
  editable?: boolean;
  onChange?: () => void;
}

export function FullScreenPhotoPreview({
  visible,
  uri,
  onDismiss,
  editable = false,
  onChange,
}: FullScreenPhotoPreviewProps) {
  const insets = useSafeAreaInsets();
  const [loadFailed, setLoadFailed] = useState(false);
  const { width: screenW, height: screenH } = Dimensions.get('window');

  React.useEffect(() => {
    if (visible) setLoadFailed(false);
  }, [visible, uri]);

  if (!uri) return null;

  const closeTop = insets.top + 12;
  const showZoom = Platform.OS === 'ios';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        {/* Image content layer — separate from overlay controls */}
        {loadFailed ? (
          <View style={styles.errorWrap} pointerEvents="none">
            <Text style={styles.errorText}>Couldn&apos;t load photo.</Text>
          </View>
        ) : showZoom ? (
          <ScrollView
            style={StyleSheet.absoluteFill}
            contentContainerStyle={styles.scrollContent}
            maximumZoomScale={4}
            minimumZoomScale={1}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            centerContent
            pinchGestureEnabled
          >
            <Image
              source={{ uri }}
              style={{ width: screenW, height: screenH }}
              resizeMode="contain"
              onError={() => setLoadFailed(true)}
              accessibilityLabel="Photo preview"
            />
          </ScrollView>
        ) : (
          <Image
            source={{ uri }}
            style={StyleSheet.absoluteFill}
            resizeMode="contain"
            onError={() => setLoadFailed(true)}
            accessibilityLabel="Photo preview"
          />
        )}

        {/* Overlay controls — fixed positions, not affected by zoom/scroll */}
        <View
          pointerEvents="box-none"
          style={[styles.overlay, { paddingTop: closeTop }]}
        >
          <TouchableOpacity
            style={styles.closeHitArea}
            onPress={onDismiss}
            accessibilityLabel="Close photo preview"
            accessibilityRole="button"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <View style={styles.closeScrim}>
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </View>
          </TouchableOpacity>

          {editable && onChange ? (
            <TouchableOpacity
              style={styles.changeHitArea}
              onPress={onChange}
              accessibilityLabel="Change photo"
              accessibilityRole="button"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.changeText}>Change</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const CLOSE_LEFT = 16;
const CLOSE_SCRIM_SIZE = 32;
const CLOSE_HIT_SIZE = 44;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#000',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 0,
  },
  closeHitArea: {
    width: CLOSE_HIT_SIZE,
    height: CLOSE_HIT_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: CLOSE_LEFT - (CLOSE_HIT_SIZE - CLOSE_SCRIM_SIZE) / 2,
  },
  closeScrim: {
    width: CLOSE_SCRIM_SIZE,
    height: CLOSE_SCRIM_SIZE,
    borderRadius: CLOSE_SCRIM_SIZE / 2,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  changeHitArea: {
    minWidth: CLOSE_HIT_SIZE,
    height: CLOSE_HIT_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  changeText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  errorWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    color: '#FFFFFF',
    fontSize: 16,
  },
});
