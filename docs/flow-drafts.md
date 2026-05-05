# Flow draft preservation rule

**Principle:** the user never loses entered data when they branch into a related sub-flow and return.

## Rule

When a root flow (e.g. Quick Save, New Place) launches a sub-flow (e.g. New Place from within Quick Save, or the Place Picker from Item Edit), the parent draft **must survive** the round-trip. On return from the sub-flow, the parent flow resumes from the step it was on with all typed data intact.

## What counts as a sub-flow

- New Place opened from Quick Save Step 2 ("Where?")
- Place Picker opened from Item Edit or Bulk Move
- Photo Picker opened from Quick Save / New Item / New Place / Edit screens
- Parent Place picker inside New Place form

## State carrier: `useAddFlow`

`src/stores/useAddFlow.ts` holds all in-progress add/save state in memory. Key behaviors:

| Event | Action |
|---|---|
| Root flow opened | `begin(intent)` — resets only if no active flow |
| Sub-flow opened | Parent step freezes; sub-flow reads/writes its own slice of the store |
| Sub-flow succeeds | Sub-flow calls `setSelectedPlace(...)` or equivalent, then `router.back()` |
| Sub-flow cancelled | `router.back()` with no state change |
| Root flow saved | `reset()` after success confirmation |
| Root flow cancelled | `reset()` on `beforeRemove` or explicit Cancel tap |

## Persistence scope

Drafts are **in-memory only** — they survive modal-over-modal navigation but are cleared on app kill. AsyncStorage persistence of in-progress drafts was considered and deferred; it can be added later if user feedback shows a need (e.g. phone calls interrupting an add session).

## Adding a new flow

1. Add a new `origin` value to `AddFlowOrigin` in `useAddFlow.ts`.
2. Call `addFlow.begin({ origin: 'your-origin', ... })` when the root screen mounts.
3. Sub-flows must not call `begin()` — they read from `addFlow.placeDraft` / `addFlow.itemDraft` and write back via `updatePlaceDraft` / `updateItemDraft`.
4. On success call `addFlow.reset()`.
5. Gate reset on `beforeRemove` if the screen is a native modal to catch swipe-down dismissal.
