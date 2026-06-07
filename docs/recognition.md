# Recognition capture flow

When the `ItemAddingStartFromCamera` remote flag is on, adding an item starts
with photo capture, sends the photo to the organizer recognition API, and then
reveals the rest of the form with any recognized values prefilled. When the flag
is off, the add flow is unchanged (the full form opens immediately).

## Design

| Concern                                   | Location                                          |
| ----------------------------------------- | ------------------------------------------------- |
| API client (request, status mapping, retry/backoff, image prep) | `src/services/recognition/recognitionClient.ts` |
| Per-install device id (UUID v4 in secure storage)               | `src/services/recognition/deviceId.ts`          |
| UUID v4 helper                                                   | `src/services/recognition/uuid.ts`              |
| Tunables (base URL, timeout, threshold, retries, app key)       | `src/services/recognition/config.ts`            |
| Outcome / result types                                          | `src/services/recognition/types.ts`             |
| Flow gating + capture/recognizing/form phases                   | `app/new-item.tsx`                              |
| Feature flag                                                    | `useRemoteFlag('ItemAddingStartFromCamera')`    |

Screens call `recognize(imageUri)` and consume a normalized `RecognitionOutcome`;
they never build requests, parse server JSON, or branch on HTTP status codes.

## Flow

```
flag on → [capture] take/pick photo → [recognizing] POST /v1/recognition/recognize
        → [form] reveal fields, prefill name/category if recognized
```

- The user can **take a photo or pick one** from the library.
- While recognizing, the flow shows a bounded loading state with a **Skip** that
  reveals the form immediately. A configurable timeout
  (`RECOGNITION_TIMEOUT_MS`) also reveals the form if recognition hasn't
  finished.
- If recognized with `certainty >= 0.6`, `suggestedName` and `category` prefill
  empty fields (never clobbering anything the user already typed). Recognized
  `tags` are saved as **backend metadata on the item** (`items.tags`, a JSON
  column) and are **not surfaced in the UI**.
- If unrecognized, low-confidence, timed out, or errored, the form still opens
  so the user can finish manually. Recognition failure never blocks the user.

## API contract

`POST https://api.nobssoftware.eu/organizer/v1/recognition/recognize` (base URL
overridable via `app.json` → `extra.recognition.baseUrl`).

Headers:

- `X-App-Key` — static app key, baked in at build time (see below).
- `X-Device-Id` — persistent per-install UUID v4.
- `Content-Type: application/json`

Body: `{ "image": "<base64>" }`. Images over 10 MB are downscaled/recompressed
client-side before sending.

### Status handling

| Status | Outcome                  | Client behavior                                            |
| ------ | ------------------------ | --------------------------------------------------------- |
| 200    | `recognized`/`unrecognized` | Prefill if `certainty >= 0.6`, else open the form.     |
| 400    | `failed: bad_request`    | Stop, fall back to manual entry.                          |
| 401    | `failed: unauthorized`   | Config issue — no retry loop, fall back to manual entry.  |
| 413    | `failed: payload_too_large` | Downscale before upload; otherwise fall back.         |
| 429    | `rate_limited`           | Brief "slow down" note in the form; **no** auto-retry.   |
| 502    | `failed: upstream`       | Bounded exponential backoff retry, then manual entry.    |

## App key

The app key is read from `process.env.EXPO_PUBLIC_RECOGNITION_APP_KEY` and inlined
at build time. Provide it via an EAS build env var / EAS secret (see
`.env.example` for local dev). It is sent **only** as the `X-App-Key` header and
is never logged, surfaced in errors, or written to analytics.

## Device id

A UUID v4 is generated once on first use, stored with `expo-secure-store`
(`recognition.deviceId.v1`), and reused on every request. It is never
regenerated during normal usage; reinstalling the app may produce a new id,
which is acceptable.

## Tuning

All tunables live in `src/services/recognition/config.ts`:
`RECOGNITION_TIMEOUT_MS`, `RECOGNITION_CERTAINTY_THRESHOLD`,
`RECOGNITION_MAX_IMAGE_BYTES`, `RECOGNITION_MAX_RETRIES`,
`RECOGNITION_RETRY_BASE_MS`.

> **Native dependency:** `expo-secure-store` is a native module — picking up this
> change requires a new dev/EAS build; it does not ship via an OTA JS update.
