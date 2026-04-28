import { create } from 'zustand';
import { Item, listItems } from '../repositories/items';
import { Place, listAllPlaces } from '../repositories/places';
import { Placement, listAllPlacements } from '../repositories/placements';
import { SearchIndex, buildIndex } from '../search/index';

interface DataState {
  items: Item[];
  places: Place[];
  placements: Placement[];
  searchIndex: SearchIndex;
  isLoading: boolean;
  refresh: () => Promise<void>;
}

export const useDataStore = create<DataState>((set) => ({
  items: [],
  places: [],
  placements: [],
  searchIndex: [],
  isLoading: false,

  refresh: async () => {
    set({ isLoading: true });
    try {
      const [items, places, placements] = await Promise.all([
        listItems(),
        listAllPlaces(),
        listAllPlacements(),
      ]);
      const searchIndex = buildIndex(items, places, placements);
      set({ items, places, placements, searchIndex, isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },
}));
