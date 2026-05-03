import React from 'react';
import { Image } from 'react-native';
import { NoPhotoPlaceholder } from './NoPhotoPlaceholder';
import { radius } from '../theme/tokens';

interface PlacePhotoProps {
  uri?: string;
  size?: number;
  variant?: 'item' | 'place';
}

export function PlacePhoto({ uri, size = 56 }: PlacePhotoProps) {
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: radius.md, resizeMode: 'cover' }}
      />
    );
  }
  return <NoPhotoPlaceholder size={size} />;
}
