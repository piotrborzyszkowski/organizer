import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { NoPhotoPlaceholder } from './NoPhotoPlaceholder';
import { colors, spacing, radius, typography } from '../theme/tokens';
import type { DuplicateItemMatch, DuplicatePlaceMatch } from '../repositories/duplicates';

interface Props {
  matches: (DuplicateItemMatch | DuplicatePlaceMatch)[];
  onUseExisting: (match: DuplicateItemMatch | DuplicatePlaceMatch) => void;
  onCreateAnyway: () => void;
}

export function DuplicateWarningCard({ matches, onUseExisting, onCreateAnyway }: Props) {
  return (
    <View style={styles.card}>
      <Text style={styles.headline}>Looks like this may already exist</Text>
      {matches.map((match) => (
        <TouchableOpacity
          key={match.id}
          style={styles.matchRow}
          onPress={() => onUseExisting(match)}
          activeOpacity={0.75}
        >
          {match.photoUri ? (
            <Image source={{ uri: match.photoUri }} style={styles.thumb} />
          ) : (
            <NoPhotoPlaceholder size={36} />
          )}
          <View style={styles.matchInfo}>
            <Text style={styles.matchName} numberOfLines={1}>{match.name}</Text>
            {'currentPlaceName' in match && match.currentPlaceName ? (
              <Text style={styles.matchSub} numberOfLines={1}>{match.currentPlaceName}</Text>
            ) : null}
            {'parentPlaceName' in match && match.parentPlaceName ? (
              <Text style={styles.matchSub} numberOfLines={1}>{match.parentPlaceName}</Text>
            ) : null}
          </View>
          <Text style={styles.useText}>Use</Text>
        </TouchableOpacity>
      ))}
      <TouchableOpacity style={styles.createAnywayBtn} onPress={onCreateAnyway} activeOpacity={0.7}>
        <Text style={styles.createAnywayText}>Create anyway</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFF8E1',
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: '#FFE082',
  },
  headline: {
    ...typography.label,
    color: '#6D4C00',
  },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  thumb: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
  },
  matchInfo: {
    flex: 1,
    gap: 2,
  },
  matchName: {
    ...typography.bodySmall,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  matchSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  useText: {
    ...typography.label,
    color: colors.accent,
  },
  createAnywayBtn: {
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  createAnywayText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
});
