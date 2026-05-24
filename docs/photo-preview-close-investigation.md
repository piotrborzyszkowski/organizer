# Photo Preview Close Control — First-Load Bug Investigation

ClickUp tasks: 869de1rqr (investigation) → 869ddw7nq (fix).

## Symptom recap

On iOS, the first time `/photo-viewer` is opened in a session:

- The close X is rendered too high — visually at the top edge of the
  screen, overlapping the status-bar / notch area.
- Tapping the close in that state does not dismiss the modal.
- On every subsequent open, the close renders at the correct
  `safe-area.top + 12` position and dismisses on first tap.
- Opening the iOS native inspector "fixes" the broken state — almost
  certainly because the resulting re-render reads insets that have
  since resolved.

The pattern (only first open, only iOS, fixed by any re-render) rules
out static layout or styling errors and points at a layout-timing /
measurement race.

## Reproduction path

1. Cold-start the app.
2. From item details with a photo, tap the photo to push
   `/photo-viewer` (registered as `presentation: 'fullScreenModal'`
   in `app/_layout.tsx`).
3. Observe: the close X sits at roughly `y = 6 px` instead of the
   expected `~50–60 px` on a notched iPhone.
4. Tap the X — nothing happens.
5. Dismiss via swipe-down or back gesture.
6. Reopen `/photo-viewer` from any source — close X now renders and
   taps correctly.

Same first-open failure reproduces from place details. Subsequent opens
from any entry point work.

## Where the position comes from

`app/photo-viewer.tsx` computes the close-button top as:

```tsx
const insets = useSafeAreaInsets();
…
style={[
  styles.closeHit,
  { top: insets.top + CLOSE_TOP_GAP - (CLOSE_HIT_SIZE - CLOSE_SCRIM_SIZE) / 2 },
]}
```

With `CLOSE_TOP_GAP = 12`, `CLOSE_HIT_SIZE = 44`, `CLOSE_SCRIM_SIZE = 32`,
the formula is `insets.top + 12 - 6 = insets.top + 6`.

- On a notched iPhone with a correctly-resolved inset
  (`insets.top ≈ 47–59`), top resolves to `~53–65 px`. Correct.
- If `insets.top` is `0` at first render, top resolves to `6 px`. That is
  inside the status-bar / sensor housing area, which explains both
  observed defects:
  1. Visually "too high".
  2. Touches in that band are eaten by the iOS system (status-bar tap
     scroll-to-top, Control Center pull, notch gesture region) before
     React Native sees them — so `onPress` never fires.

## Why `insets.top` is `0` on first render

`app/_layout.tsx` mounts the provider as bare `<SafeAreaProvider>`:

```tsx
import { SafeAreaProvider } from 'react-native-safe-area-context';
…
<SafeAreaProvider>
```

Without an `initialMetrics` prop, `react-native-safe-area-context`
starts each new consuming subtree with `{ top: 0, bottom: 0, left: 0,
right: 0 }` until the native `RNCSafeAreaProvider` view has measured
itself and dispatched its first `onInsetsChange`. On a freshly
presented `fullScreenModal` screen (which is a new
`UIViewController` driven by `react-native-screens`), that measurement
lands one or more frames after the React subtree first renders. The
first render therefore positions the close button at the broken
`top: 6 px`. The follow-up measurement then re-renders it to the
correct position — but by then the user has already tried to tap.

## Why subsequent opens work

After the first photo-viewer mount, the SafeAreaProvider has cached
non-zero insets at that scene's level. The next push reuses the cached
value on the very first render, so the close button paints in the
right spot immediately.

## Why the inspector "fixes" it

Opening the inspector forces a JS re-render of the visible tree.
By that point the deferred `onInsetsChange` has already fired and the
context holds the real values, so the next render uses them.

## Hypotheses checked

| # | Hypothesis | Verdict |
|---|---|---|
| 1 | Close is rendered before final safe-area values are available. | **Confirmed root cause.** Provider has no `initialMetrics`. |
| 2 | Gesture/zoom layer overlaps the close on first mount only. | Rejected. Close is already a sibling of `GestureHandlerRootView` (commit `c8d819e`); even if it weren't, that wouldn't change on the second open. |
| 3 | Layout uses a stale or zero-height measurement that settles later. | Same family as #1 — yes, but the specific stale value is the safe-area inset, not the close-button's own frame. |
| 4 | StatusBar / modal presentation changes geometry only on first mount. | Indirect contributor: `presentation: 'fullScreenModal'` is what creates the new RN-screens UIViewController whose insets need a fresh measurement. Without it (e.g. a regular push), the bug would not appear. |
| 5 | Inspector / devtools cause a re-render. | Confirmed — explains the workaround. |
| 6 | Image loading or animation completion changes stacking. | Rejected. The bug is reproducible with no image visible (URI failure path) and persists across `onLoadEnd`. |

## Decision

### Chosen fix

Pass `initialMetrics={initialWindowMetrics}` to the root
`SafeAreaProvider` in `app/_layout.tsx`.

`initialWindowMetrics` is queried synchronously at module load from the
host UIWindow's `safeAreaInsets`, so consumers receive correct values
on the very first render — including new modal screens. This removes
the inset-resolution race entirely.

Defensive belt: in `photo-viewer.tsx`, clamp the top with
`Math.max(insets.top, 44)`. `initialWindowMetrics` is documented as
possibly `null` in headless / Jest environments, and a sane minimum
keeps the close out of the system-touch band even in that edge case.

### Rejected alternatives

- **Replace `useSafeAreaInsets` with `<SafeAreaView edges={['top']}>`.**
  Works for photo-viewer, but only papers over the issue in that one
  file and leaves every other modal screen (new-place, edit-place,
  new-item, edit-item, camera) exposed to the same race the next time
  one of them depends on `insets.top` for layout.
- **Delay rendering the close until `insets.top > 0`.** Causes a
  visible flash of empty header on first open and still depends on the
  same broken measurement to recover.
- **Hardcode `top: 56`.** Fixes iOS notch devices but breaks iPads,
  iPhone SE, landscape, and Android.
- **`Math.max(insets.top, 44)` alone, without `initialMetrics`.** Fixes
  the visible photo-viewer symptom only; insets still read `0` on the
  first frame for any other consumer, and the close will still "jump"
  from the clamped value down to the resolved inset.

### Why this is root-cause, not symptom

The defect is "consumers see `insets.top = 0` for one render frame on
modal mount". Fixing the provider so that initial frame already has
real values eliminates the entire class of bug for every screen, not
just the symptom on the close button. The defensive `Math.max` keeps
the close safely outside the system-touch band even if `initialMetrics`
is ever unavailable, but is not load-bearing.

### Expected outcome

First open and later opens behave identically: close X paints at
`safe-area.top + 12` from the very first frame, and the tap dismisses
the modal without any prior re-render.
