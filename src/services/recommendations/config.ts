/**
 * Static configuration for the post-add recommendation integration.
 *
 * Tunables live here (not inline in screens) so the timeout and limits can be
 * adjusted without touching UI logic. The app key is read from a build-time env
 * var and is never logged or surfaced to the user.
 */
import Constants from 'expo-constants';

type RecommendationsExtra = { recommendations?: { baseUrl?: string } };

/**
 * API base URL. Overridable via app.json `extra.recommendations.baseUrl`, but
 * defaults to the same organizer API host the recognition client already uses.
 */
export const RECOMMENDATIONS_BASE_URL: string =
  (Constants.expoConfig?.extra as RecommendationsExtra | undefined)?.recommendations?.baseUrl ??
  'https://api.nobssoftware.eu';

/**
 * Accessory-suggestions endpoint, per the finalized contract (task 869du6yn6):
 * `POST /v1/organizer/accessory-suggestions`.
 *
 * NOTE: the `v1/organizer` segment order here is intentional — it matches the
 * finalized contract verbatim. It is *inverted* relative to the recognition
 * endpoint (`/organizer/v1/recognition/recognize`); see docs/recommendations.md
 * for the flagged follow-up to reconcile the two on the backend.
 */
export const RECOMMENDATIONS_ENDPOINT = '/v1/organizer/accessory-suggestions';

/**
 * Static app key baked into the binary at build time. Treated as a secret: it
 * is sent only as the `X-App-Key` header and must never appear in logs,
 * analytics, or UI. Falls back to the recognition key so a single organizer API
 * credential can cover both endpoints during rollout.
 */
export const RECOMMENDATIONS_APP_KEY: string =
  process.env.EXPO_PUBLIC_RECOMMENDATIONS_APP_KEY ??
  process.env.EXPO_PUBLIC_RECOGNITION_APP_KEY ??
  '';

/**
 * Short total time budget for a recommendation fetch. Recommendations are
 * optional enrichment, so the budget is deliberately tight — on timeout the
 * client shows nothing rather than making the user wait.
 */
export const RECOMMENDATIONS_TIMEOUT_MS = 4000;

/** Hard cap on CTAs rendered, regardless of how many the server returns. */
export const RECOMMENDATIONS_MAX_CTAS = 3;
