import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { getDb } from '../src/db/client';
import { useDataStore } from '../src/stores/useDataStore';
import { colors } from '../src/theme/tokens';

export default function RootLayout() {
  const refresh = useDataStore((state) => state.refresh);

  useEffect(() => {
    getDb().then(() => refresh());
  }, [refresh]);

  return (
    <>
      <StatusBar style="dark" />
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
          name="quick-save"
          options={{ title: 'Save location', presentation: 'modal' }}
        />
        <Stack.Screen
          name="new-place"
          options={{ title: 'New place', presentation: 'modal' }}
        />
        <Stack.Screen name="item/[id]" options={{ title: '' }} />
        <Stack.Screen name="place/[id]" options={{ title: '' }} />
        <Stack.Screen
          name="edit-place"
          options={{ title: 'Edit place', presentation: 'modal' }}
        />
        <Stack.Screen
          name="new-item"
          options={{ title: 'New item', presentation: 'modal' }}
        />
        <Stack.Screen
          name="edit-item"
          options={{ title: 'Edit item', presentation: 'modal' }}
        />
      </Stack>
    </>
  );
}
