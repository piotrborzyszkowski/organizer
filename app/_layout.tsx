import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { getDb } from '../src/db/client';
import { initFts } from '../src/db/fts';
import { useDataStore } from '../src/stores/useDataStore';
import { useViewModePrefs } from '../src/stores/useViewModePrefs';
import { useFirstRun } from '../src/stores/useFirstRun';
import { useRemoteConfig } from '../src/stores/useRemoteConfig';
import { checkForOtaUpdate } from '../src/services/updates/otaUpdates';
import { RecommendationTray } from '../src/ui/RecommendationTray';
import { colors } from '../src/theme/tokens';

export default function RootLayout() {
  const refresh = useDataStore((state) => state.refresh);
  const hydrateViewMode = useViewModePrefs((s) => s.hydrate);
  const hydrateFirstRun = useFirstRun((s) => s.hydrate);
  const initRemoteConfig = useRemoteConfig((s) => s.init);

  useEffect(() => {
    getDb()
      .then(() => initFts())
      .then(() => refresh());
    hydrateViewMode();
    hydrateFirstRun();
    // Non-blocking: applies cached values then refreshes in the background.
    initRemoteConfig();
    // Fire-and-forget OTA update check. Never awaited, so startup is never
    // coupled to the network; a downloaded update applies on the next cold start.
    void checkForOtaUpdate();
  }, [refresh, hydrateViewMode, hydrateFirstRun, initRemoteConfig]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <StatusBar style="dark" backgroundColor={colors.background} translucent={false} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.textPrimary,
          contentStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="(home)" options={{ headerShown: false, title: 'Where I Left It' }} />
        <Stack.Screen
          name="new-place"
          options={{ title: 'New place', presentation: 'modal' }}
        />
        <Stack.Screen name="item/[id]" options={{ title: '' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="place/[id]" options={{ title: '' }} />
        <Stack.Screen
          name="edit-place"
          options={{ title: 'Edit place', presentation: 'modal' }}
        />
        <Stack.Screen
          name="new-item"
          options={{ title: 'Add item', presentation: 'modal' }}
        />
        <Stack.Screen
          name="edit-item"
          options={{ title: 'Edit item', presentation: 'modal' }}
        />
        <Stack.Screen
          name="camera"
          options={{ headerShown: false, presentation: 'fullScreenModal' }}
        />
        <Stack.Screen
          name="photo-viewer"
          options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }}
        />
      </Stack>
      {/* Global, dismissible CTA tray shown after a successful item add. */}
      <RecommendationTray />
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
