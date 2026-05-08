import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ViewMode = 'list' | 'grid';

const KEY = 'viewMode';
const LEGACY_KEY_ITEMS = 'viewMode.items';
const LEGACY_KEY_PLACES = 'viewMode.places';

interface ViewModePrefsState {
  mode: ViewMode;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setMode: (mode: ViewMode) => void;
}

export const useViewModePrefs = create<ViewModePrefsState>((set) => ({
  mode: 'list',
  hydrated: false,

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw === 'list' || raw === 'grid') {
        set({ mode: raw, hydrated: true });
        return;
      }
      // Migrate from per-screen legacy keys: prefer items, fall back to places.
      const [itemsRaw, placesRaw] = await Promise.all([
        AsyncStorage.getItem(LEGACY_KEY_ITEMS),
        AsyncStorage.getItem(LEGACY_KEY_PLACES),
      ]);
      const legacy = (itemsRaw ?? placesRaw) as ViewMode | null;
      const mode: ViewMode = legacy === 'grid' ? 'grid' : 'list';
      set({ mode, hydrated: true });
      AsyncStorage.setItem(KEY, mode).catch(() => {});
      AsyncStorage.multiRemove([LEGACY_KEY_ITEMS, LEGACY_KEY_PLACES]).catch(() => {});
    } catch {
      set({ hydrated: true });
    }
  },

  setMode: (mode) => {
    set({ mode });
    AsyncStorage.setItem(KEY, mode).catch(() => {});
  },
}));
