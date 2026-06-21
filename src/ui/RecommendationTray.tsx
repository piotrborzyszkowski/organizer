/**
 * Post-add recommendation CTA tray.
 *
 * A dismissible bottom tray that surfaces up to 3 "you may also need" CTAs after
 * an item is added. Rendered globally (see app/_layout.tsx) and driven entirely
 * by `useRecommendations`, so it can appear over whichever screen the user lands
 * on after saving. Shows nothing unless the store has visible CTAs.
 *
 * Behavior is intentionally minimal and non-intrusive:
 * - animates in from the bottom over ~200ms,
 * - opens each CTA's URL in the external browser,
 * - dismisses immediately and stays hidden for that item this session.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useRecommendations } from '../stores/useRecommendations';
import { colors, spacing, typography } from '../theme/tokens';

/** Caps tray width on tablets/large screens so buttons don't stretch. */
const MAX_CONTENT_WIDTH = 480;

export function RecommendationTray() {
  const visible = useRecommendations((s) => s.visible);
  const ctas = useRecommendations((s) => s.ctas);
  const dismiss = useRecommendations((s) => s.dismiss);
  const insets = useSafeAreaInsets();

  const anim = useRef(new Animated.Value(0)).current;
  const [height, setHeight] = useState(0);

  useEffect(() => {
    if (visible) {
      anim.setValue(0);
      Animated.timing(anim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    }
  }, [visible, anim]);

  if (!visible || ctas.length === 0) return null;

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [height || 240, 0],
  });

  function openCta(url: string) {
    // Fire-and-forget; never block the current screen. Failures (e.g. no app to
    // handle the URL) are swallowed — the tray stays as-is.
    Linking.openURL(url).catch(() => {});
  }

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.anchor, { paddingBottom: insets.bottom }]}
    >
      <Animated.View
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
        style={[styles.tray, { transform: [{ translateY }] }]}
      >
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            You may also need
          </Text>
          <TouchableOpacity
            onPress={dismiss}
            style={styles.dismiss}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Dismiss recommendations"
          >
            <Ionicons name="close" size={22} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {ctas.map((cta, index) => (
          <TouchableOpacity
            key={`${index}-${cta.url}`}
            style={styles.cta}
            activeOpacity={0.8}
            onPress={() => openCta(cta.url)}
            accessibilityRole="link"
            accessibilityLabel={cta.label}
            accessibilityHint="Opens in your browser"
          >
            <Text style={styles.ctaLabel} numberOfLines={1}>
              {cta.label}
            </Text>
            <Ionicons name="open-outline" size={18} color={colors.accent} />
          </TouchableOpacity>
        ))}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  tray: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    backgroundColor: colors.surfaceElevated,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.md,
    gap: spacing.sm,
    // Subtle top shadow / elevation to separate the tray from page content.
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
    flex: 1,
  },
  dismiss: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -spacing.sm,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ctaLabel: {
    ...typography.label,
    fontSize: 16,
    color: colors.textPrimary,
    flex: 1,
    textAlign: 'left',
  },
});
