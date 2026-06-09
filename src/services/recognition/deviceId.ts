/**
 * Per-install device identifier for recognition requests.
 *
 * A UUID v4 is generated once on first use, persisted in platform secure
 * storage, and reused on every subsequent request from this installation. It is
 * never regenerated during normal usage (an in-memory cache guards against
 * churn within a session; reinstall may produce a new id, which is acceptable).
 *
 * All request code must obtain the id through `getDeviceId()` so the
 * generation/persistence logic lives in exactly one place.
 */
import * as SecureStore from 'expo-secure-store';

import { uuidv4 } from './uuid';

/** SecureStore key. Bumping the suffix would intentionally rotate the id. */
const DEVICE_ID_KEY = 'recognition.deviceId.v1';

const DIAG_PREFIX = '[recognition:deviceId]';

let cached: string | null = null;
let inflight: Promise<string> | null = null;

function diag(message: string): void {
  console.info(`${DIAG_PREFIX} ${message}`); // eslint-disable-line no-console
}

async function resolveDeviceId(): Promise<string> {
  try {
    const existing = await SecureStore.getItemAsync(DEVICE_ID_KEY);
    if (existing) {
      cached = existing;
      return existing;
    }
  } catch {
    // Read failed (e.g. unsupported platform). Fall through to generate; the
    // in-memory cache still prevents regeneration within this session.
    diag('secure read failed, generating ephemeral id');
  }

  const id = uuidv4();
  try {
    await SecureStore.setItemAsync(DEVICE_ID_KEY, id);
    diag('generated and persisted new device id');
  } catch {
    diag('secure write failed, using session-only id');
  }
  cached = id;
  return id;
}

/**
 * Returns the persistent per-install device id, generating and storing it on
 * first use. Concurrent callers share a single in-flight resolution.
 */
export async function getDeviceId(): Promise<string> {
  if (cached) return cached;
  if (!inflight) {
    inflight = resolveDeviceId().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

/** Test-only: clear the in-memory cache so persistence can be re-exercised. */
export function __resetDeviceIdCacheForTests(): void {
  cached = null;
  inflight = null;
}
