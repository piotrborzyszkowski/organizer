import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useFirstRun } from '../stores/useFirstRun';
import { Button } from './Button';
import { colors, spacing, typography } from '../theme/tokens';

export function FirstRunWelcome() {
  const { markSeen } = useFirstRun();

  function handleCreateHome() {
    markSeen();
    router.push({ pathname: '/new-place', params: { defaultName: 'Home' } });
  }

  function handleSkip() {
    markSeen();
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Image
          source={require('../../assets/logo-mark.png')}
          style={styles.logoMark}
          resizeMode="contain"
        />
        <Text style={styles.headline}>Find your stuff faster</Text>
        <Text style={styles.body}>
          Items live in places. Places can nest — your glasses might be in the Dresser, which is in
          the Bedroom. Search finds them wherever they are.
        </Text>
        <View style={styles.actions}>
          <Button label="Create a starter place" onPress={handleCreateHome} />
          <Button label="Skip" variant="ghost" onPress={handleSkip} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.lg,
  },
  logoMark: {
    width: 80,
    height: 80,
    borderRadius: 18,
    marginBottom: spacing.sm,
  },
  headline: {
    ...typography.h1,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  body: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
});
