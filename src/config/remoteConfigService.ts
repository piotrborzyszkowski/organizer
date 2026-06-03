/**
 * Remote config service: the only place that talks to the network and to local
 * cache storage for remote config. Screens/components must consume config
 * through the centralized store (`useRemoteConfig`), never by fetching here or
 * hitting the hosted URL directly.
 *
 * All operations degrade safely: any fetch/parse/cache failure resolves to the
 * caller's fallback rather than throwing, so app startup is never blocked.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

import {
  ParsedRemoteConfig,
  RemoteConfig,
  parseRemoteConfig,
} from './remoteConfigDefaults';

/** AsyncStorage key for the last known resolved remote config. */
const CACHE_KEY = 'remoteConfig.cache.v1';

/** Hard cap so a slow/unreachable host can never stall the background refresh. */
const FETCH_TIMEOUT_MS = 5000;

/**
 * Fixed HTTPS URL backed by S3 (CloudFront optional). Configurable via
 * app.json `extra.remoteConfig.url`; the constant is the explicit fallback so
 * the path/versioning stays simple and visible.
 */
export const REMOTE_CONFIG_URL: string =
  (Constants.expoConfig?.extra as { remoteConfig?: { url?: string } } | undefined)?.remoteConfig
    ?.url ??
  'https://where-i-left-it-config.s3.amazonaws.com/organizer/remote-config.json';

/** Where a resolved config value came from, for diagnostics and UI/debug use. */
export type RemoteConfigSource = 'default' | 'cache' | 'remote';

export interface CachedRemoteConfig {
  config: RemoteConfig;
  version: number | null;
  fetchedAt: number;
}

const DIAG_PREFIX = '[remoteConfig]';

function diag(message: string, detail?: unknown): void {
  // Lightweight diagnostics only — heavy observability is out of scope.
  if (detail !== undefined) {
    console.info(`${DIAG_PREFIX} ${message}`, detail); // eslint-disable-line no-console
  } else {
    console.info(`${DIAG_PREFIX} ${message}`); // eslint-disable-line no-console
  }
}

/** Read the last known resolved config from local storage. Never throws. */
export async function loadCachedConfig(): Promise<CachedRemoteConfig | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) {
      diag('cache load: empty');
      return null;
    }
    const parsed = JSON.parse(raw) as CachedRemoteConfig;
    if (parsed == null || typeof parsed !== 'object' || typeof parsed.config !== 'object') {
      diag('cache load: malformed, ignoring');
      return null;
    }
    diag('cache load: success', { version: parsed.version });
    return parsed;
  } catch (err) {
    diag('cache load: failed', err);
    return null;
  }
}

/** Persist the last known resolved config. Never throws. */
export async function saveCachedConfig(cached: CachedRemoteConfig): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cached));
    diag('cache write: success', { version: cached.version });
  } catch (err) {
    diag('cache write: failed', err);
  }
}

/**
 * Fetch and parse the hosted config, merging valid values onto `base`.
 * Resolves to `null` on any network/parse failure (the caller keeps its
 * existing cached/default values). Times out so it can never block startup.
 */
export async function fetchRemoteConfig(base: RemoteConfig): Promise<ParsedRemoteConfig | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(REMOTE_CONFIG_URL, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      diag('fetch: non-OK response', res.status);
      return null;
    }
    let raw: unknown;
    try {
      raw = await res.json();
    } catch (parseErr) {
      diag('fetch: JSON parse failed', parseErr);
      return null;
    }
    const parsed = parseRemoteConfig(base, raw);
    diag('fetch: success', { version: parsed.version });
    return parsed;
  } catch (err) {
    diag('fetch: failed', err);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
