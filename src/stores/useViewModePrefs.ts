import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ViewMode = 'list' | 'grid';

const KEY_ITEMS = 'viewMode.items';
const KEY_PLACES = 'viewMode.places';

interface ViewModePrefsState {
  itemsMode: ViewMode;
  placesMode: ViewMode;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setItemsMode: (mode: ViewMode) => void;
  setPlacesMode: (mode: ViewMode) => void;
}

export const useViewModePrefs = create<ViewModePrefsState>((set) => ({
  itemsMode: 'list',
  placesMode: 'list',
  hydrated: false,

  hydrate: async () => {
    try {
      const [itemsRaw, placesRaw] = await Promise.all([
        AsyncStorage.getItem(KEY_ITEMS),
        AsyncStorage.getItem(KEY_PLACES),
      ]);
      const itemsMode = (itemsRaw as ViewMode | null) ?? 'list';
      const placesMode = (placesRaw as ViewMode | null) ?? 'list';
      set({ itemsMode, placesMode, hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },

  setItemsMode: (mode) => {
    set({ itemsMode: mode });
    AsyncStorage.setItem(KEY_ITEMS, mode).catch(() => {});
  },

  setPlacesMode: (mode) => {
    set({ placesMode: mode });
    AsyncStorage.setItem(KEY_PLACES, mode).catch(() => {});
  },
}));
