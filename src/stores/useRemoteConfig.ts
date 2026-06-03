import { create } from 'zustand';

import {
  REMOTE_CONFIG_DEFAULTS,
  RemoteConfig,
  RemoteConfigKey,
} from '../config/remoteConfigDefaults';
import {
  RemoteConfigSource,
  fetchRemoteConfig,
  loadCachedConfig,
  saveCachedConfig,
} from '../config/remoteConfigService';

/**
 * Centralized, app-facing access to remote config.
 *
 * Effective value falls back in order: fresh remote -> cached -> local default.
 * Defaults are present synchronously from first render, so reads are always
 * safe even before `init()` has run or if every network/cache layer fails.
 *
 * Usage:
 *   const startFromCamera = useRemoteConfig((s) => s.config.ItemAddingStartFromCamera);
 *   // or the typed helper:
 *   const startFromCamera = useRemoteFlag('ItemAddingStartFromCamera');
 */
interface RemoteConfigState {
  config: RemoteConfig;
  source: RemoteConfigSource;
  version: number | null;
  /** True once the cache layer has been consulted (init's first phase done). */
  hydrated: boolean;
  /**
   * Non-blocking bootstrap: applies cached values immediately if present, then
   * refreshes from the hosted URL in the background. Safe to call once on app
   * start; never rejects.
   */
  init: () => Promise<void>;
  /** Fetch fresh config and apply it if successful. Never rejects. */
  refresh: () => Promise<void>;
}

export const useRemoteConfig = create<RemoteConfigState>((set, get) => ({
  config: { ...REMOTE_CONFIG_DEFAULTS },
  source: 'default',
  version: null,
  hydrated: false,

  init: async () => {
    // Phase 1: load last known cached values (fast, local).
    const cached = await loadCachedConfig();
    if (cached) {
      set({ config: { ...REMOTE_CONFIG_DEFAULTS, ...cached.config }, source: 'cache', version: cached.version });
    }
    set({ hydrated: true });

    // Phase 2: refresh from the network in the background. Errors are swallowed
    // by refresh(); startup continues with cached/default values regardless.
    await get().refresh();
  },

  refresh: async () => {
    const parsed = await fetchRemoteConfig(REMOTE_CONFIG_DEFAULTS);
    if (!parsed) {
      return; // keep current cached/default values
    }
    set({ config: parsed.config, source: 'remote', version: parsed.version });
    await saveCachedConfig({
      config: parsed.config,
      version: parsed.version,
      fetchedAt: Date.now(),
    });
  },
}));

/** Typed convenience selector for a single flag. */
export function useRemoteFlag<K extends RemoteConfigKey>(key: K): RemoteConfig[K] {
  return useRemoteConfig((s) => s.config[key]);
}
