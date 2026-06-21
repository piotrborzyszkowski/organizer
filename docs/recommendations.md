# Post-add recommendation CTAs

After an item is added successfully, the app optionally fetches up to **3**
"you may also need" shopping suggestions and shows them in a dismissible bottom
tray. The feature is **progressive enhancement**: the add-item flow always
succeeds on its own, and any failure, timeout, or empty result simply shows
nothing.

The whole experience is gated by the `OrganizerAccessorySuggestionsEnabled`
remote flag (default **off**), independent of (and in addition to) the backend's
own `OrganizerAccessorySuggestionsEnabled` flag.

## Design

| Concern                                          | Location                                            |
| ------------------------------------------------ | --------------------------------------------------- |
| API client (request, validation, timeout)        | `src/services/recommendations/recommendationsClient.ts` |
| Tunables (base URL, endpoint, timeout, app key)   | `src/services/recommendations/config.ts`            |
| Request / CTA types                               | `src/services/recommendations/types.ts`             |
| Tray state + non-blocking trigger + session dismiss | `src/stores/useRecommendations.ts`                |
| Dismissible bottom tray UI                        | `src/ui/RecommendationTray.tsx` (mounted in `app/_layout.tsx`) |
| Add-item integration (fire after save)            | `app/new-item.tsx` → `doSave()`                     |
| Feature flag                                      | `useRemoteFlag('OrganizerAccessorySuggestionsEnabled')` |

The add-item screen calls `requestRecommendations(itemId, input)` and forgets
it; the tray is fed entirely by the store and rendered globally, so it appears
over whichever screen the user lands on after saving.

## Flow

```
item saved ──► (flag on) requestRecommendations(itemId, { itemName, category, tags })
            │     └─ POST /organizer/v1/accessory-suggestions  (≤ 4s budget)
            │          ├─ ok + ≥1 valid CTA  ──► tray animates in (~200ms)
            │          └─ fail / timeout / empty ──► nothing shown
            └──► success + navigation happen immediately, never awaiting the fetch
```

- The fetch is **never awaited**: item creation success and navigation do not
  depend on it.
- On **failure, timeout, or empty results**, no UI and no error are shown.
- **Dismissals are remembered per item for the session**: the tray never
  auto-reopens for an item the user dismissed, but a *different* item can show
  it again.
- A late response for a superseded item is ignored (see the request-token guard
  in `useRecommendations`).

## Endpoint contract

The client talks to the backend accessory-suggestions endpoint
(see backend task `869du0reu`). Base URL defaults to the organizer API host
(`https://api.nobssoftware.eu`), overridable via
`app.json` → `extra.recommendations.baseUrl`.

```
POST /organizer/v1/accessory-suggestions
Content-Type: application/json
X-App-Key: <organizer api key>
```

### Request body

Built from data already available in the add-item flow. `itemName` is required;
everything else is optional and omitted when empty.

```json
{
  "itemName": "battery operated dewalt drill",
  "brand": "DeWalt",
  "category": "drill",
  "tags": ["battery", "tool", "workshop"]
}
```

### Response body

```json
{
  "items": [
    { "label": "Need dewalt battery?", "url": "https://www.amazon.com/s?k=dewalt+battery" },
    { "label": "Need screws?", "url": "https://www.amazon.com/s?k=screws" }
  ]
}
```

- `items` is an array of length **0–3**. The client also accepts a `ctas` array
  as an alias for resilience to either field name.
- Each entry has:
  - `label` — human-readable CTA text, rendered **exactly as returned** (the
    client never invents or rewrites copy).
  - `url` — destination link.

### Success / failure semantics (client view)

| Server outcome                                   | Client behavior            |
| ------------------------------------------------ | -------------------------- |
| `200` with ≥1 valid CTA                           | Show tray with up to 3 CTAs |
| `200` with `0` CTAs / empty array                 | Show nothing               |
| Feature-disabled typed response (e.g. `403`/`409`)| Show nothing               |
| `4xx` / `5xx`                                     | Show nothing               |
| Network error / timeout / malformed body          | Show nothing               |

The client **never throws** and **never surfaces an error** for this fetch —
every non-success path collapses to an empty list.

### Validation rules (client-side)

- `label` must be a non-empty string (trimmed); blank labels are dropped.
- `url` must be an absolute **http/https** URL. Relative paths, `javascript:`,
  `data:`, and malformed values are dropped silently.
- Long labels are truncated to a single line with an ellipsis; the full label is
  preserved for accessibility (`accessibilityLabel`).
- If more than 3 valid CTAs are returned, only the first 3 are kept.

### Timeout & retry

- Total budget: `RECOMMENDATIONS_TIMEOUT_MS` (**4s**). On expiry the fetch is
  aborted and nothing is shown.
- **No retries.** Recommendations are optional; a single attempt keeps the
  feature cheap and non-intrusive.

## Tray UI (summary)

- Fixed to the bottom, above the safe area and any persistent navigation;
  content width capped on large screens.
- Header: title **You may also need** on the left, dismiss control (44×44 touch
  target, `Dismiss recommendations` a11y label) on the right.
- 1–3 full-width stacked buttons (min height 48, 12px radius, left-aligned label
  with a trailing external-link icon), 8px gap.
- Animates in from the bottom over ~200ms; dismiss hides it immediately.
- Tapping a CTA opens its URL in the external browser without blocking the
  current screen.
