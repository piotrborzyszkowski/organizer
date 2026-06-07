/**
 * Recognition API client.
 *
 * The single integration point between the capture flow and the organizer
 * recognition service. Screens call `recognize(imageUri)` and receive a
 * normalized `RecognitionOutcome`; they never build requests, parse JSON, or
 * branch on HTTP status codes.
 *
 * Guarantees:
 * - Never rejects — every failure resolves to a `failed`/`rate_limited`
 *   outcome so the user can always fall back to manual entry.
 * - Bounded by a total time budget (incl. 502 backoff retries) so the flow can
 *   reveal the form on time.
 * - Never logs the app key or request body.
 */
import * as FileSystem from 'expo-file-system/legacy';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

import {
  RECOGNITION_APP_KEY,
  RECOGNITION_BASE_URL,
  RECOGNITION_CERTAINTY_THRESHOLD,
  RECOGNITION_ENDPOINT,
  RECOGNITION_MAX_IMAGE_BYTES,
  RECOGNITION_MAX_RETRIES,
  RECOGNITION_RETRY_BASE_MS,
  RECOGNITION_TIMEOUT_MS,
} from './config';
import { getDeviceId } from './deviceId';
import { RecognitionOutcome } from './types';

const DIAG_PREFIX = '[recognition]';

/** Full endpoint URL, resolved once. Safe to log (contains no secrets). */
const RECOGNITION_URL = `${RECOGNITION_BASE_URL}${RECOGNITION_ENDPOINT}`;

function diag(message: string, detail?: unknown): void {
  // Lightweight diagnostics only. Never pass headers/body here — the app key
  // and image bytes must not reach logs.
  if (detail !== undefined) {
    console.info(`${DIAG_PREFIX} ${message}`, detail); // eslint-disable-line no-console
  } else {
    console.info(`${DIAG_PREFIX} ${message}`); // eslint-disable-line no-console
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function fileSize(uri: string): Promise<number | null> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists ? info.size ?? null : null;
  } catch {
    return null;
  }
}

/**
 * Reads the local image as base64, downscaling/recompressing first if it
 * exceeds the server's raw size limit so we avoid predictable 413s.
 */
async function prepareImageBase64(uri: string): Promise<string> {
  const size = await fileSize(uri);
  if (size != null && size > RECOGNITION_MAX_IMAGE_BYTES) {
    diag('image over limit, downscaling', { size });
    const resized = await manipulateAsync(uri, [{ resize: { width: 1600 } }], {
      compress: 0.6,
      format: SaveFormat.JPEG,
      base64: true,
    });
    if (resized.base64) return resized.base64;
    return FileSystem.readAsStringAsync(resized.uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
  }
  return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
}

/** Maps a 2xx body / non-2xx status into a normalized outcome. */
async function mapResponse(res: Response): Promise<RecognitionOutcome> {
  switch (res.status) {
    case 200:
      break;
    case 400:
      diag('bad_request (400)');
      return { kind: 'failed', reason: 'bad_request' };
    case 401:
      diag('unauthorized (401) — check app key configuration');
      return { kind: 'failed', reason: 'unauthorized' };
    case 413:
      diag('payload_too_large (413)');
      return { kind: 'failed', reason: 'payload_too_large' };
    case 429:
      diag('rate_limited (429)');
      return { kind: 'rate_limited' };
    case 502:
      diag('upstream_error (502)');
      return { kind: 'failed', reason: 'upstream' };
    default:
      diag('unexpected status', res.status);
      // 5xx is treated as transient (retryable); other 4xx as a request issue.
      return { kind: 'failed', reason: res.status >= 500 ? 'upstream' : 'bad_request' };
  }

  let json: unknown;
  try {
    json = await res.json();
  } catch (err) {
    diag('response JSON parse failed', err);
    return { kind: 'failed', reason: 'invalid_response' };
  }

  const result = (json as { result?: Record<string, unknown> } | null)?.result;
  if (!result || typeof result !== 'object') {
    diag('response missing result object');
    return { kind: 'failed', reason: 'invalid_response' };
  }

  const certainty = typeof result.certainty === 'number' ? result.certainty : 0;
  const recognized = result.recognized === true && certainty >= RECOGNITION_CERTAINTY_THRESHOLD;
  if (!recognized) {
    diag('unrecognized', { certainty });
    return { kind: 'unrecognized', certainty };
  }

  const tags = Array.isArray(result.tags)
    ? result.tags.filter((t): t is string => typeof t === 'string')
    : [];
  diag('recognized', { certainty });
  return {
    kind: 'recognized',
    suggestedName: typeof result.suggestedName === 'string' ? result.suggestedName : null,
    category: typeof result.category === 'string' ? result.category : null,
    tags,
    certainty,
  };
}

/** A single network attempt, bounded by `budgetMs` and an optional caller signal. */
async function attemptRecognize(
  body: string,
  deviceId: string,
  budgetMs: number,
  externalSignal?: AbortSignal,
): Promise<RecognitionOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), budgetMs);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onExternalAbort);
  }

  const startedAt = Date.now();
  try {
    diag('request → POST', { url: RECOGNITION_URL, budgetMs });
    const res = await fetch(RECOGNITION_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-App-Key': RECOGNITION_APP_KEY,
        'X-Device-Id': deviceId,
      },
      body,
    });
    diag('response ←', { status: res.status, latencyMs: Date.now() - startedAt });
    return await mapResponse(res);
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    if (controller.signal.aborted) {
      diag('attempt aborted/timed out', { latencyMs });
      return { kind: 'failed', reason: 'timeout' };
    }
    diag('network error', { message: err instanceof Error ? err.message : 'unknown', latencyMs });
    return { kind: 'failed', reason: 'network' };
  } finally {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }
}

export interface RecognizeOptions {
  /** Total budget incl. retries. Defaults to RECOGNITION_TIMEOUT_MS. */
  timeoutMs?: number;
  /** Caller-controlled cancellation (e.g. the user skipped to manual entry). */
  signal?: AbortSignal;
}

/**
 * Sends an image to the recognition endpoint and resolves to a normalized
 * outcome. Retries 502s with bounded exponential backoff, but only while the
 * overall time budget allows. Never throws.
 */
export async function recognize(
  imageUri: string,
  opts: RecognizeOptions = {},
): Promise<RecognitionOutcome> {
  const deadline = Date.now() + (opts.timeoutMs ?? RECOGNITION_TIMEOUT_MS);

  let base64: string;
  try {
    base64 = await prepareImageBase64(imageUri);
  } catch (err) {
    diag('image prepare failed', err instanceof Error ? err.message : 'unknown');
    return { kind: 'failed', reason: 'image' };
  }

  const deviceId = await getDeviceId();
  const body = JSON.stringify({ image: base64 });

  // Approximate raw image bytes from base64 length (~4/3 expansion). Useful for
  // debugging 413s without logging the payload itself.
  diag('starting recognition', {
    url: RECOGNITION_URL,
    deviceId,
    appKeyConfigured: RECOGNITION_APP_KEY.length > 0,
    approxImageBytes: Math.floor((base64.length * 3) / 4),
  });

  for (let attempt = 0; ; attempt++) {
    if (opts.signal?.aborted) return { kind: 'failed', reason: 'timeout' };
    const remaining = deadline - Date.now();
    if (remaining <= 0) return { kind: 'failed', reason: 'timeout' };

    const outcome = await attemptRecognize(body, deviceId, remaining, opts.signal);

    const retryable = outcome.kind === 'failed' && outcome.reason === 'upstream';
    if (retryable && attempt < RECOGNITION_MAX_RETRIES) {
      const backoff = RECOGNITION_RETRY_BASE_MS * 2 ** attempt;
      if (deadline - Date.now() > backoff) {
        diag('retrying after upstream error', { attempt: attempt + 1, backoff });
        await sleep(backoff);
        continue;
      }
    }
    diag('outcome', { kind: outcome.kind });
    return outcome;
  }
}
