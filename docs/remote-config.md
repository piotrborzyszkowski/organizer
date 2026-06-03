# Remote config (S3-based, MVP)

A small, robust remote-config layer that lets us override selected app settings
from a hosted JSON file — **without** a backend or a full feature-flag platform.
It is intentionally simple so it can later be replaced by Split if needed.

## Design

| Concern            | Location                                  |
| ------------------ | ----------------------------------------- |
| Types + defaults + schema/parsing | `src/config/remoteConfigDefaults.ts` |
| Fetch / cache I/O / diagnostics   | `src/config/remoteConfigService.ts`  |
| App-facing store/hook             | `src/stores/useRemoteConfig.ts`      |
| Bootstrap (non-blocking)          | `app/_layout.tsx` → `init()`         |
| Hosted artifact (upload to S3)    | `config/remote-config.json`          |

Screens/components must read config through `useRemoteConfig` /
`useRemoteFlag`, never by fetching the URL directly.

### Effective value resolution

```
fresh remote  ->  cached  ->  local default
```

Defaults are present synchronously from first render. `init()` applies cached
values immediately (if any), then refreshes from the hosted URL in the
background. App startup never waits on the network, and any
fetch/parse/cache failure degrades safely to the previous layer.

## Hosted file

Served from a fixed HTTPS URL backed by S3 (CloudFront optional), treated as
public and read-only by the app. The URL is configured in
`app.json` → `extra.remoteConfig.url` (with an explicit fallback in
`remoteConfigService.ts`).

Shape (kept aligned with the app-side schema):

```json
{
  "version": 1,
  "values": {
    "ItemAddingStartFromCamera": false
  }
}
```

- `version` — optional integer for troubleshooting / controlled evolution.
- `values` — map of supported keys. A flat object (without the `values`
  wrapper) is also tolerated.
- Unknown fields are ignored. Invalid values fall back to cached/default rather
  than corrupting the effective config.

### Updating

1. Edit `config/remote-config.json` (the source of truth in the repo).
2. Upload it to the configured S3 path.
3. Clients pick it up on next app start (background refresh).

> Treat this file as **non-secret**. Never put secrets in it, and do not use it
> as the only gate for sensitive backend functionality.

## Supported keys

| Key                         | Type    | Default | Notes                                    |
| --------------------------- | ------- | ------- | ---------------------------------------- |
| `ItemAddingStartFromCamera` | boolean | `false` | Scaffolding flag; no behavior wired yet. |

## Adding a key

1. Add it to `RemoteConfig`, `REMOTE_CONFIG_DEFAULTS`, and `VALIDATORS` in
   `remoteConfigDefaults.ts` (defaults and schema stay in lock-step).
2. Add it explicitly to `config/remote-config.json` and re-upload.
3. Read it via `useRemoteFlag('YourKey')`.

## Diagnostics

`remoteConfigService.ts` logs lightweight `[remoteConfig]` console messages for
fetch success/failure, JSON parse/validation failure, cache load/write, and the
resolved version. The store also tracks `source` (`default` | `cache` |
`remote`) for debugging which layer provided the current values.
