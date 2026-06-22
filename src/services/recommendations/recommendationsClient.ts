/**
 * Recommendation API client.
 *
 * The single integration point between the add-item success path and the
 * organizer accessory-suggestions service. Callers invoke
 * `fetchRecommendations(input)` and receive a validated list of 0–3 CTAs; they
 * never build requests, parse JSON, or branch on HTTP status codes.
 *
 * Guarantees:
 * - Never rejects — every failure (network, timeout, non-2xx, malformed body,
 *   feature-disabled) resolves to an empty list so the caller can simply show
 *   nothing.
 * - Bounded by a short time budget so it can never delay or block the UI.
 * - Never logs the app key or request body.
 */
import { getDeviceId } from '../recognition';
import {
  RECOMMENDATIONS_APP_KEY,
  RECOMMENDATIONS_BASE_URL,
  RECOMMENDATIONS_ENDPOINT,
  RECOMMENDATIONS_MAX_CTAS,
  RECOMMENDATIONS_TIMEOUT_MS,
} from './config';
import { RecommendationCta, RecommendationRequest } from './types';

const DIAG_PREFIX = '[recommendations]';

/** Full endpoint URL, resolved once. Safe to log (contains no secrets). */
const RECOMMENDATIONS_URL = `${RECOMMENDATIONS_BASE_URL}${RECOMMENDATIONS_ENDPOINT}`;

function diag(message: string, detail?: unknown): void {
  // Lightweight diagnostics only. Never pass headers/body here.
  if (detail !== undefined) {
    console.info(`${DIAG_PREFIX} ${message}`, detail); // eslint-disable-line no-console
  } else {
    console.info(`${DIAG_PREFIX} ${message}`); // eslint-disable-line no-console
  }
}

/**
 * Only absolute http/https destinations are renderable; anything else (relative
 * paths, `javascript:`, `data:`, malformed strings) is dropped. A regex keeps
 * this dependency-free and avoids relying on React Native's partial `URL`
 * polyfill.
 */
function isSafeHttpUrl(raw: unknown): raw is string {
  return typeof raw === 'string' && /^https?:\/\/[^\s]+$/i.test(raw.trim());
}

/**
 * Validates and normalizes a raw response into render-ready CTAs.
 *
 * Accepts either `{ items: [...] }` (backend accessory-suggestions contract) or
 * `{ ctas: [...] }` (frontend contract alias) so the client is resilient to
 * either field name. Drops entries with a missing/blank label or an
 * unsafe/malformed URL, then caps at the configured maximum.
 */
export function parseRecommendations(json: unknown): RecommendationCta[] {
  const root = json as { items?: unknown; ctas?: unknown } | null;
  const rawList = Array.isArray(root?.items)
    ? root!.items
    : Array.isArray(root?.ctas)
      ? root!.ctas
      : null;
  if (!rawList) {
    diag('response missing items/ctas array');
    return [];
  }

  const ctas: RecommendationCta[] = [];
  for (const entry of rawList) {
    const candidate = entry as { label?: unknown; url?: unknown } | null;
    const label = typeof candidate?.label === 'string' ? candidate.label.trim() : '';
    const url = candidate?.url;
    if (!label || !isSafeHttpUrl(url)) {
      diag('dropping invalid CTA');
      continue;
    }
    ctas.push({ label, url: url.trim() });
    if (ctas.length >= RECOMMENDATIONS_MAX_CTAS) break;
  }
  return ctas;
}

/**
 * Fetches up to 3 complementary-item CTAs for a freshly added item.
 *
 * Resolves to an empty list on any failure, timeout, feature-disabled response,
 * or empty/invalid payload. Never throws. The optional `signal` lets the caller
 * cancel (e.g. when the item context changes before the response arrives).
 */
export async function fetchRecommendations(
  input: RecommendationRequest,
  opts: { signal?: AbortSignal } = {},
): Promise<RecommendationCta[]> {
  const itemName = input.itemName.trim();
  if (!itemName) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RECOMMENDATIONS_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort();
  if (opts.signal) {
    if (opts.signal.aborted) controller.abort();
    else opts.signal.addEventListener('abort', onExternalAbort);
  }

  // Only the supported v1 fields are sent. `locale`/`marketplace` are reserved
  // by the finalized contract and intentionally omitted for now.
  const body = JSON.stringify({
    itemName,
    brand: input.brand?.trim() || undefined,
    category: input.category?.trim() || undefined,
    tags: input.tags && input.tags.length > 0 ? input.tags : undefined,
  });

  const deviceId = await getDeviceId();

  const startedAt = Date.now();
  try {
    diag('request → POST', { url: RECOMMENDATIONS_URL });
    const res = await fetch(RECOMMENDATIONS_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-App-Key': RECOMMENDATIONS_APP_KEY,
        'X-Device-Id': deviceId,
      },
      body,
    });
    diag('response ←', { status: res.status, latencyMs: Date.now() - startedAt });

    // 403 feature_disabled is *expected* availability gating, not a server
    // fault: treat it as a clean no-op (show nothing), same as an empty result.
    if (res.status === 403) {
      diag('feature_disabled (403) — recommendations gated off');
      return [];
    }

    // Any other non-2xx (400/401/429/502 upstream_error, etc.) is a
    // non-blocking failure: recommendations are never essential, so show
    // nothing rather than surfacing an error.
    if (!res.ok) return [];

    const json = (await res.json()) as unknown;
    return parseRecommendations(json);
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    if (controller.signal.aborted) {
      diag('aborted/timed out', { latencyMs });
    } else {
      diag('network error', {
        message: err instanceof Error ? err.message : 'unknown',
        latencyMs,
      });
    }
    return [];
  } finally {
    clearTimeout(timer);
    if (opts.signal) opts.signal.removeEventListener('abort', onExternalAbort);
  }
}
