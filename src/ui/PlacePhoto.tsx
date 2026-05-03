import React from 'react';
import { View, Image, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius } from '../theme/tokens';

interface PlacePhotoProps {
  uri?: string;
  size?: number;
  variant?: 'item' | 'place';
}

export function PlacePhoto({ uri, size = 56, variant = 'place' }: PlacePhotoProps) {
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: radius.sm, resizeMode: 'cover' }}
      />
    );
  }

  const iconSize = Math.round(size * 0.45);
  const iconName = variant === 'item' ? 'construct-outline' : 'file-tray-stacked-outline';

  return (
    <View style={[styles.placeholder, { width: size, height: size, borderRadius: radius.sm }]}>
      <Ionicons name={iconName as any} size={iconSize} color={colors.textTertiary} />
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
