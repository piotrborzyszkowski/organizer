// Module-level singleton used to pass a newly-created place back to Quick Save
// after the New Place modal closes. Cleared on read.
let _pendingNewPlace: { id: string; name: string } | null = null;

export function setPendingNewPlace(place: { id: string; name: string }): void {
  _pendingNewPlace = place;
}

export function consumePendingNewPlace(): { id: string; name: string } | null {
  const val = _pendingNewPlace;
  _pendingNewPlace = null;
  return val;
}
