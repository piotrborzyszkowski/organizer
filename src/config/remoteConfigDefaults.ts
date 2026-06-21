/**
 * Typed local defaults and schema for the S3-based remote config (MVP).
 *
 * Every supported remote-config key MUST have an explicit local default here.
 * The app never relies on a missing/undefined remote value: defaults are the
 * floor that the cached and fresh-remote layers merge on top of.
 *
 * Keep this intentionally small and stable. This is not a full feature-flag
 * platform — it is a low-complexity layer that can later be replaced by Split.
 */

export interface RemoteConfig {
  /**
   * When true, the "add item" flow should start from the camera.
   * Scaffolding flag only — no behavior is wired to it yet.
   */
  ItemAddingStartFromCamera: boolean;
  /**
   * When true, a successful item add fires a non-blocking accessory-suggestions
   * fetch and may show the recommendation CTA tray. Off by default — the backend
   * endpoint is itself feature-flagged (OrganizerAccessorySuggestionsEnabled).
   */
  OrganizerAccessorySuggestionsEnabled: boolean;
}

export type RemoteConfigKey = keyof RemoteConfig;

/** Explicit, in-code defaults used when no remote/cached value is available. */
export const REMOTE_CONFIG_DEFAULTS: Readonly<RemoteConfig> = Object.freeze({
  ItemAddingStartFromCamera: false,
  OrganizerAccessorySuggestionsEnabled: false,
});

/**
 * Per-key validators. Each returns the typed value when the raw input is valid,
 * or `undefined` when it should be ignored (so the key keeps its cached/default
 * value). Adding a new key requires adding both a default above and a validator
 * here, which keeps the schema and defaults in lock-step.
 */
const VALIDATORS: { [K in RemoteConfigKey]: (raw: unknown) => RemoteConfig[K] | undefined } = {
  ItemAddingStartFromCamera: (raw) => (typeof raw === 'boolean' ? raw : undefined),
  OrganizerAccessorySuggestionsEnabled: (raw) => (typeof raw === 'boolean' ? raw : undefined),
};

/** Result of parsing a hosted payload: the merged config plus its version. */
export interface ParsedRemoteConfig {
  config: RemoteConfig;
  version: number | null;
}

/**
 * Hosted JSON shape (kept aligned with the file uploaded to S3):
 *
 *   { "version": 1, "values": { "ItemAddingStartFromCamera": false } }
 *
 * A flat object of values (without the wrapper) is also tolerated so the file
 * can evolve safely. Unknown fields are ignored; invalid values fall back to
 * the provided base rather than corrupting the effective config.
 */
export function parseRemoteConfig(base: RemoteConfig, raw: unknown): ParsedRemoteConfig {
  if (raw == null || typeof raw !== 'object') {
    return { config: { ...base }, version: null };
  }

  const root = raw as Record<string, unknown>;
  const version = typeof root.version === 'number' ? root.version : null;
  const values =
    root.values != null && typeof root.values === 'object'
      ? (root.values as Record<string, unknown>)
      : root;

  const merged: RemoteConfig = { ...base };
  (Object.keys(VALIDATORS) as RemoteConfigKey[]).forEach((key) => {
    const validated = VALIDATORS[key](values[key]);
    if (validated !== undefined) {
      // Assigning a validated value of the key's own type.
      (merged[key] as RemoteConfig[typeof key]) = validated;
    }
  });

  return { config: merged, version };
}
