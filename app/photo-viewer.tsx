import React, { useState } from 'react';
import {
  View,
  Image,
  StyleSheet,
  TouchableOpacity,
  Text,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import { colors, typography } from '../src/theme/tokens';

const MIN_SCALE = 1;
const MAX_SCALE = 5;
const SWIPE_DOWN_DISMISS_THRESHOLD = 120;
const CLOSE_LEFT = 16;
const CLOSE_TOP_GAP = 12;
const CLOSE_SCRIM_SIZE = 32;
const CLOSE_HIT_SIZE = 44;
// Defensive floor: if SafeAreaProvider hasn't resolved insets yet (e.g.
// initialWindowMetrics is null in headless / test environments), keep the
// close out of the iOS status-bar / sensor-housing region where the system
// swallows taps. See docs/photo-preview-close-investigation.md.
const MIN_SAFE_TOP = 44;

export default function PhotoViewerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ uri?: string }>();
  const uri = Array.isArray(params.uri) ? params.uri[0] : params.uri;
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [errored, setErrored] = useState(false);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);

  function dismiss() {
    router.back();
  }

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      const next = savedScale.value * e.scale;
      scale.value = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
    })
    .onEnd(() => {
      savedScale.value = scale.value;
      if (scale.value <= MIN_SCALE + 0.01) {
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
      }
    });

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      if (scale.value > MIN_SCALE + 0.01) {
        translateX.value = savedTranslateX.value + e.translationX;
        translateY.value = savedTranslateY.value + e.translationY;
      } else {
        // At base scale, only allow downward drag for dismiss.
        translateY.value = Math.max(0, e.translationY);
      }
    })
    .onEnd((e) => {
      if (scale.value > MIN_SCALE + 0.01) {
        savedTranslateX.value = translateX.value;
        savedTranslateY.value = translateY.value;
      } else if (e.translationY > SWIPE_DOWN_DISMISS_THRESHOLD) {
        runOnJS(dismiss)();
      } else {
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
      }
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.value > MIN_SCALE + 0.01) {
        scale.value = withTiming(1);
        savedScale.value = 1;
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
      } else {
        scale.value = withTiming(2);
        savedScale.value = 2;
      }
    });

  const composed = Gesture.Simultaneous(pinch, pan, doubleTap);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <>
      <Stack.Screen options={{ headerShown: false, contentStyle: { backgroundColor: '#000' } }} />
      <View style={styles.root}>
        <GestureHandlerRootView style={StyleSheet.absoluteFill}>
          <View style={styles.backdrop}>
            {uri ? (
              <GestureDetector gesture={composed}>
                <Animated.View style={[styles.imageWrap, animatedStyle]} pointerEvents="box-none">
                  {loading && !errored ? (
                    <ActivityIndicator
                      size="large"
                      color={colors.white}
                      style={StyleSheet.absoluteFill}
                    />
                  ) : null}
                  {errored ? (
                    <View style={styles.errorWrap}>
                      <Text style={styles.errorText}>Couldn&apos;t load photo.</Text>
                    </View>
                  ) : (
                    <Image
                      source={{ uri }}
                      style={styles.image}
                      resizeMode="contain"
                      onLoadStart={() => setLoading(true)}
                      onLoadEnd={() => setLoading(false)}
                      onError={() => { setErrored(true); setLoading(false); }}
                    />
                  )}
                </Animated.View>
              </GestureDetector>
            ) : (
              <View style={styles.errorWrap}>
                <Text style={styles.errorText}>Couldn&apos;t load photo.</Text>
              </View>
            )}
          </View>
        </GestureHandlerRootView>

        {/* Close button — sibling of GestureHandlerRootView so the parent pan/pinch detector
            cannot intercept the tap. Position is derived from safe-area insets directly. */}
        <TouchableOpacity
          onPress={dismiss}
          accessibilityRole="button"
          accessibilityLabel="Close photo preview"
          activeOpacity={0.7}
          style={[
            styles.closeHit,
            {
              top:
                Math.max(insets.top, MIN_SAFE_TOP) +
                CLOSE_TOP_GAP -
                (CLOSE_HIT_SIZE - CLOSE_SCRIM_SIZE) / 2,
            },
          ]}
        >
          <View style={styles.closeScrim}>
            <Ionicons name="close" size={20} color="#FFFFFF" />
          </View>
        </TouchableOpacity>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
  },
  backdrop: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageWrap: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  closeHit: {
    position: 'absolute',
    left: CLOSE_LEFT - (CLOSE_HIT_SIZE - CLOSE_SCRIM_SIZE) / 2,
    width: CLOSE_HIT_SIZE,
    height: CLOSE_HIT_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    elevation: 10,
  },
  closeScrim: {
    width: CLOSE_SCRIM_SIZE,
    height: CLOSE_SCRIM_SIZE,
    borderRadius: CLOSE_SCRIM_SIZE / 2,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorText: {
    ...typography.body,
    color: colors.white,
  },
});
