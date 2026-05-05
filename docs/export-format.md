# Export format

The export produced by Settings → Export your data is a JSON file with the following top-level shape:

```json
{
  "schemaVersion": 1,
  "exportedAt": "2026-05-05T12:00:00.000Z",
  "appVersion": "1.0.0",
  "places": [...],
  "items": [...],
  "placements": [...]
}
```

## Fields

### `places[]`
Full `Place` records as stored in the database, including `parentPlaceId` (hierarchy), `isFavorite`, and `lastUsedAt`.

### `items[]`
Full `Item` records including `normalizedName`, `category`, `notes`, and `photoUri`.

### `placements[]`
Full `Placement` records linking items to places with timestamps.

## Photo URIs

Photos are included as **local file URIs** only (e.g. `file:///data/user/0/.../places/...jpg`). Photo binaries are **not** bundled in the JSON. If you move the export to another device, photos will not resolve.

This decision was made deliberately for v1 to keep export simple and fast. A future version may offer a zip bundle with photos included.

## Import

Import is **not implemented in v1**. The `schemaVersion` field reserves the path for a future import feature. When import lands, it will need:
- Conflict resolution (same item name exists locally?)
- Schema validation against `schemaVersion`
- Photo re-download / re-attach flow

## Versioning

Increment `schemaVersion` whenever a breaking structural change is made to the export shape. Non-breaking additions (new optional fields) do not require a version bump.
