/**
 * Static configuration for the recognition integration.
 *
 * Tunables live here (not inline in screens) so the timeout and thresholds can
 * be adjusted without touching UI logic. The app key is read from a build-time
 * env var and is never logged or surfaced to the user.
 */
import Constants from 'expo-constants';

type RecognitionExtra = { recognition?: { baseUrl?: string } };

/** API base URL. Overridable via app.json `extra.recognition.baseUrl`. */
export const RECOGNITION_BASE_URL: string =
  (Constants.expoConfig?.extra as RecognitionExtra | undefined)?.recognition?.baseUrl ??
  'https://api.nobssoftware.eu';

export const RECOGNITION_ENDPOINT = '/organizer/v1/recognition/recognize';

/**
 * Static app key baked into the binary at build time from an EAS build env var
 * (`EXPO_PUBLIC_RECOGNITION_APP_KEY`). Treated as a secret: it is sent only as
 * the `X-App-Key` header and must never appear in logs, analytics, or UI.
 */
export const RECOGNITION_APP_KEY: string = process.env.EXPO_PUBLIC_RECOGNITION_APP_KEY ?? '';

/**
 * Total time budget for a recognition attempt, including any 502 backoff
 * retries. When this elapses the flow reveals the manual form regardless of
 * whether a response has arrived.
 */
export const RECOGNITION_TIMEOUT_MS = 8000;

/** Max raw image size the server accepts; larger images are downscaled client-side. */
export const RECOGNITION_MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** certainty below this is treated as "not recognized" for UX purposes. */
export const RECOGNITION_CERTAINTY_THRESHOLD = 0.6;

/** Bounded backoff retries for transient upstream (502) errors. */
export const RECOGNITION_MAX_RETRIES = 2;
export const RECOGNITION_RETRY_BASE_MS = 400;
