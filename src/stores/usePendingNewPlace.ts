import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { consumePendingNewPlace } from './pendingPlace';

/**
 * Drains the pending-new-place signal whenever the calling screen regains
 * focus. Use this on any screen that opens PlacePicker with allowCreate, so
 * a place created from the picker's "Create place {query}" row is auto-
 * selected on return.
 */
export function usePendingNewPlace(onSelect: (place: { id: string; name: string }) => void) {
  useFocusEffect(
    useCallback(() => {
      const pending = consumePendingNewPlace();
      if (pending) {
        onSelect(pending);
      }
    }, [onSelect]),
  );
}
