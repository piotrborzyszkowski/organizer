import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius } from '../theme/tokens';

interface NoPhotoPlaceholderProps {
  size?: number;
}

export function NoPhotoPlaceholder({ size = 56 }: NoPhotoPlaceholderProps) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.md,
        backgroundColor: colors.surfaceElevated,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name="image-outline" size={Math.round(size * 0.38)} color={colors.border} />
    </View>
  );
}
