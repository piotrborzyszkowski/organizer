import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'firstRunSeen';

interface FirstRunState {
  firstRunSeen: boolean;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  markSeen: () => void;
}

export const useFirstRun = create<FirstRunState>((set) => ({
  firstRunSeen: false,
  hydrated: false,

  hydrate: async () => {
    try {
      const val = await AsyncStorage.getItem(KEY);
      set({ firstRunSeen: val === 'true', hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },

  markSeen: () => {
    set({ firstRunSeen: true });
    AsyncStorage.setItem(KEY, 'true').catch(() => {});
  },
}));
