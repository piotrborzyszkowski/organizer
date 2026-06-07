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
| Publish script                    | `scripts/upload-remote-config.mjs` (`npm run config:upload`) |
| Hosting infrastructure (IaC)      | `infra/terraform/`                   |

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

Served from `https://assets.nobssoftware.eu/organizer/remote-config.json` — a
private S3 bucket fronted by CloudFront (HTTPS, OAC), treated as public and
read-only by the app. The URL is configured in `app.json` →
`extra.remoteConfig.url` (with an explicit fallback in `remoteConfigService.ts`).

The hosting is provisioned with Terraform in [`infra/terraform/`](../infra/terraform/README.md)
(S3 + CloudFront + ACM + Route 53 in the existing `nobssoftware.eu` zone).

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
2. Publish it: `npm run config:upload` (validates → uploads → invalidates the
   CloudFront cache). Use `-- --dry-run` to preview. The script auto-detects the
   bucket and distribution from Terraform outputs, or reads `ASSETS_BUCKET` /
   `CLOUDFRONT_DISTRIBUTION_ID` from the environment.
3. Clients pick it up on next app start (background refresh).

### Provisioning (one-time)

```bash
cd infra/terraform
terraform init
terraform apply
```

See [`infra/terraform/README.md`](../infra/terraform/README.md) for details and
prerequisites.

> Treat this file as **non-secret**. Never put secrets in it, and do not use it
> as the only gate for sensitive backend functionality.

## Supported keys

| Key                         | Type    | Default | Notes                                                                 |
| --------------------------- | ------- | ------- | --------------------------------------------------------------------- |
| `ItemAddingStartFromCamera` | boolean | `false` | When on, item creation starts at photo capture + runs recognition. See [recognition.md](./recognition.md). |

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
