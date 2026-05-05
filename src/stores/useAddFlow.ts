import { create } from 'zustand';

export type AddFlowOrigin =
  | 'home-items'
  | 'home-places'
  | 'place-detail-save-item'
  | 'place-detail-add-child'
  | 'item-detail';

export interface AddFlowIntent {
  origin: AddFlowOrigin;
  prefilledItemName?: string;
  lockedItemId?: string;
  lockedItemName?: string;
  prefilledPlaceId?: string;
  prefilledPlaceName?: string;
  parentPlaceId?: string;
  parentPlaceName?: string;
  returnTo?: string;
}

interface ItemDraft {
  query: string;
  selectedItem: { id: string; name: string } | null;
}

interface PlaceDraft {
  name: string;
  parentId?: string;
  parentName?: string;
  notes: string;
  photoUri?: string;
}

export type AddFlowStep = 'item' | 'place' | 'new-place' | 'confirm';

interface AddFlowState {
  intent: AddFlowIntent | null;
  itemDraft: ItemDraft;
  placeDraft: PlaceDraft;
  step: AddFlowStep;

  begin: (intent: AddFlowIntent) => void;
  reset: () => void;
  updateItemDraft: (patch: Partial<ItemDraft>) => void;
  updatePlaceDraft: (patch: Partial<PlaceDraft>) => void;
  setSelectedPlace: (place: { id: string; name: string }) => void;
  setStep: (step: AddFlowStep) => void;
}

const DEFAULT_ITEM_DRAFT: ItemDraft = { query: '', selectedItem: null };
const DEFAULT_PLACE_DRAFT: PlaceDraft = { name: '', notes: '' };

export const useAddFlow = create<AddFlowState>((set, get) => ({
  intent: null,
  itemDraft: DEFAULT_ITEM_DRAFT,
  placeDraft: DEFAULT_PLACE_DRAFT,
  step: 'item',

  begin: (intent) => {
    // Reset only when no active flow or starting fresh from a root origin
    const current = get().intent;
    const isSubFlow =
      current !== null &&
      (intent.origin === 'home-places' || intent.origin === 'place-detail-add-child');
    if (isSubFlow) return;

    const itemDraft: ItemDraft = {
      query: intent.prefilledItemName ?? (intent.lockedItemId ? (intent.lockedItemName ?? '') : ''),
      selectedItem:
        intent.lockedItemId
          ? { id: intent.lockedItemId, name: intent.lockedItemName ?? '' }
          : null,
    };

    const placeDraft: PlaceDraft = {
      name: '',
      parentId: intent.parentPlaceId,
      parentName: intent.parentPlaceName,
      notes: '',
    };

    set({
      intent,
      itemDraft,
      placeDraft,
      step: intent.prefilledPlaceId ? 'item' : 'item',
    });
  },

  reset: () =>
    set({
      intent: null,
      itemDraft: DEFAULT_ITEM_DRAFT,
      placeDraft: DEFAULT_PLACE_DRAFT,
      step: 'item',
    }),

  updateItemDraft: (patch) =>
    set((s) => ({ itemDraft: { ...s.itemDraft, ...patch } })),

  updatePlaceDraft: (patch) =>
    set((s) => ({ placeDraft: { ...s.placeDraft, ...patch } })),

  setSelectedPlace: (place) =>
    set((s) => ({
      // Store the selected place in placeDraft so quick-save can read it back
      placeDraft: { ...s.placeDraft, _selected: place } as PlaceDraft & {
        _selected: { id: string; name: string };
      },
    })),

  setStep: (step) => set({ step }),
}));

// Convenience: get the place selected from the store (used after sub-flow returns)
export function consumeSelectedPlace(
  state: AddFlowState,
): { id: string; name: string } | null {
  const draft = state.placeDraft as PlaceDraft & {
    _selected?: { id: string; name: string };
  };
  return draft._selected ?? null;
}
