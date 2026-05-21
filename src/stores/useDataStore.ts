import { create } from 'zustand';
import { Item, listItems } from '../repositories/items';
import { Place, listAllPlaces } from '../repositories/places';
import { Placement, listAllPlacements } from '../repositories/placements';
import { Category, listAllCategories } from '../repositories/categories';
import { SearchIndex, buildIndex } from '../search/index';
import { getInHandMovementsMap, Movement } from '../repositories/movements';

interface DataState {
  items: Item[];
  places: Place[];
  placements: Placement[];
  categories: Category[];
  searchIndex: SearchIndex;
  /** Map from itemId → latest Movement for items currently in-hand */
  inHandMap: Map<string, Movement>;
  isLoading: boolean;
  refresh: () => Promise<void>;
}

export const useDataStore = create<DataState>((set) => ({
  items: [],
  places: [],
  placements: [],
  categories: [],
  searchIndex: [],
  inHandMap: new Map(),
  isLoading: false,

  refresh: async () => {
    set({ isLoading: true });
    try {
      const [items, places, placements, categories, inHandMap] = await Promise.all([
        listItems(),
        listAllPlaces(),
        listAllPlacements(),
        listAllCategories(),
        getInHandMovementsMap(),
      ]);
      const searchIndex = buildIndex(items, places, placements);
      set({ items, places, placements, categories, searchIndex, inHandMap, isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },
}));
