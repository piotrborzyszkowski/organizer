import React from 'react';
import { View, Image, StyleSheet } from 'react-native';
import { colors, radius } from '../theme/tokens';

interface PlacePhotoProps {
  uri?: string;
  size?: number;
}

export function PlacePhoto({ uri, size = 56 }: PlacePhotoProps) {
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: radius.sm, resizeMode: 'cover' }}
      />
    );
  }

  return (
    <View
      style={[
        styles.placeholder,
        { width: size, height: size, borderRadius: radius.sm },
      ]}
    >
      <View style={styles.icon} />
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: '40%',
    height: '40%',
    borderRadius: 999,
    backgroundColor: colors.border,
  },
});
