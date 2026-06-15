# OTA updates (Expo EAS Update)

The app checks for an Expo OTA update on every cold start and, if one is
available, downloads it in the background. A downloaded update is applied on the
**next** cold start — there is no forced reload prompt.

## How it works

- Native config lives in `app.json` under `expo.updates`:
  - `url` points at the EAS Update endpoint for this project.
  - `fallbackToCacheTimeout: 0` makes the native launcher boot from the cached
    bundle immediately, so startup is **never blocked** waiting on the network.
  - `checkAutomatically: "NEVER"` disables the implicit native check so the
    behavior is driven explicitly (and testably) from JS.
  - `runtimeVersion.policy: "appVersion"` ties each update to the app version,
    matching `appVersionSource: "remote"` in `eas.json`.
- The check itself is `checkForOtaUpdate()` in
  `src/services/updates/otaUpdates.ts`, called fire-and-forget from
  `app/_layout.tsx`. It is never `await`ed, so it cannot couple startup to the
  network. The reachability check is capped by a small timeout
  (`CHECK_TIMEOUT_MS`, 10s); the background download is left unbounded so it can
  still finish on slow networks. Every failure path resolves quietly — a failed
  check or download never stops the app from opening.
- Diagnostics are logged with the `[ota]` prefix.

## Verifying in a real build

OTA updates are disabled in Expo Go and dev clients (`Updates.isEnabled` is
`false`), so this must be verified in a real EAS build:

1. Build and install a `preview` or `production` build:
   `eas build --profile preview`.
2. Open the app once so the current bundle is the running update.
3. Ship a JS-only change and publish an update to the matching channel:
   `eas update --channel preview --message "test ota"`.
4. Cold-start the app. Watch device logs for the `[ota]` lines:
   `update available — downloading in background` →
   `update downloaded; will apply on next cold start`. The UI should stay
   responsive throughout.
5. Cold-start the app a second time. It should now be running the new bundle.

To confirm graceful failure, repeat step 4 in airplane mode: the app should open
normally and log `update check/download failed — continuing normally`.
