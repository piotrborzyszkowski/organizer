/**
 * Expo OTA update check, run on cold app start.
 *
 * Design goals (see ClickUp 869dq4733):
 * - Non-blocking by default. `checkForOtaUpdate()` is fire-and-forget; the root
 *   layout never `await`s it, so startup is never coupled to the network.
 * - If a startup-coupled wait ever is introduced, the reachability check is
 *   capped by a small timeout (`CHECK_TIMEOUT_MS`) so a slow/hung network can
 *   never make startup feel broken.
 * - When an update is available it is downloaded in the background and applied
 *   on the *next* cold start. We deliberately do not call `reloadAsync()` — no
 *   forced reload prompt for this slice.
 * - Every failure path resolves quietly. A failed check or download must never
 *   stop the app from opening normally.
 * - Lightweight diagnostics (prefixed `[ota]`) make the behavior inspectable
 *   during testing without leaking anything sensitive.
 */
import * as Updates from 'expo-updates';

const DIAG_PREFIX = '[ota]';

/**
 * Upper bound on the *check* (reachability) step only. The background download
 * is intentionally left unbounded so updates still complete on slow networks —
 * it runs off the startup path and never blocks the UI.
 */
const CHECK_TIMEOUT_MS = 10_000;

function diag(message: string, detail?: unknown): void {
  if (detail !== undefined) {
    console.info(`${DIAG_PREFIX} ${message}`, detail); // eslint-disable-line no-console
  } else {
    console.info(`${DIAG_PREFIX} ${message}`); // eslint-disable-line no-console
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * Check for an available Expo OTA update and, if found, download it in the
 * background. Always resolves — callers fire-and-forget and never branch on it.
 */
export async function checkForOtaUpdate(): Promise<void> {
  // Disabled in Expo Go, dev clients, or when no `updates` config is present.
  // Treat as a no-op so local development and tests behave predictably.
  if (!Updates.isEnabled) {
    diag('updates not enabled in this build — skipping check');
    return;
  }

  try {
    diag('checking for update', {
      runtimeVersion: Updates.runtimeVersion,
      channel: Updates.channel,
    });

    const check = await withTimeout(
      Updates.checkForUpdateAsync(),
      CHECK_TIMEOUT_MS,
      'checkForUpdateAsync',
    );

    // `isRollBackToEmbedded` is a server-issued directive to revert to the
    // embedded bundle; it arrives with `isAvailable: false` and must still be
    // fetched so it applies on the next cold start.
    if (!check.isAvailable && !check.isRollBackToEmbedded) {
      diag('no update available');
      return;
    }

    diag(
      check.isRollBackToEmbedded
        ? 'roll back to embedded directive — applying in background'
        : 'update available — downloading in background',
    );
    const fetched = await Updates.fetchUpdateAsync();

    if (fetched.isNew || fetched.isRollBackToEmbedded) {
      diag('update stored; will apply on next cold start');
    } else {
      diag('fetch completed with no new update to store');
    }
  } catch (error) {
    // Swallow everything: timeouts, offline, server errors, download failures.
    // The app must still open normally and use whatever bundle it launched with.
    diag('update check/download failed — continuing normally', describeError(error));
  }
}
