import { useRecommendations } from './useRecommendations';
import { fetchRecommendations } from '../services/recommendations';

jest.mock('../services/recommendations', () => ({
  fetchRecommendations: jest.fn(),
}));

const mockFetch = fetchRecommendations as jest.Mock;

const CTAS = [{ label: 'Need screws?', url: 'https://www.amazon.com/s?k=screws' }];

function resetStore() {
  useRecommendations.setState({
    ctas: [],
    itemKey: null,
    visible: false,
    dismissedKeys: new Set<string>(),
  });
}

describe('useRecommendations', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetStore();
  });

  it('shows the tray when a request resolves with at least one CTA', async () => {
    mockFetch.mockResolvedValue(CTAS);
    await useRecommendations.getState().requestRecommendations('item-1', { itemName: 'drill' });
    const state = useRecommendations.getState();
    expect(state.visible).toBe(true);
    expect(state.ctas).toEqual(CTAS);
    expect(state.itemKey).toBe('item-1');
  });

  it('stays hidden when the request resolves with no CTAs', async () => {
    mockFetch.mockResolvedValue([]);
    await useRecommendations.getState().requestRecommendations('item-1', { itemName: 'drill' });
    expect(useRecommendations.getState().visible).toBe(false);
  });

  it('does not re-show the tray for an item dismissed this session', async () => {
    mockFetch.mockResolvedValue(CTAS);
    await useRecommendations.getState().requestRecommendations('item-1', { itemName: 'drill' });
    useRecommendations.getState().dismiss();
    expect(useRecommendations.getState().visible).toBe(false);

    mockFetch.mockClear();
    await useRecommendations.getState().requestRecommendations('item-1', { itemName: 'drill' });
    expect(mockFetch).not.toHaveBeenCalled();
    expect(useRecommendations.getState().visible).toBe(false);
  });

  it('can show the tray again for a different item', async () => {
    mockFetch.mockResolvedValue(CTAS);
    await useRecommendations.getState().requestRecommendations('item-1', { itemName: 'drill' });
    useRecommendations.getState().dismiss();

    await useRecommendations.getState().requestRecommendations('item-2', { itemName: 'saw' });
    const state = useRecommendations.getState();
    expect(state.visible).toBe(true);
    expect(state.itemKey).toBe('item-2');
  });

  it('ignores a stale response superseded by a newer request', async () => {
    let resolveFirst: (v: typeof CTAS) => void = () => {};
    mockFetch.mockImplementationOnce(
      () => new Promise((resolve) => { resolveFirst = resolve; }),
    );
    mockFetch.mockResolvedValueOnce([
      { label: 'Need blade?', url: 'https://www.amazon.com/s?k=blade' },
    ]);

    const first = useRecommendations.getState().requestRecommendations('item-1', { itemName: 'drill' });
    const second = useRecommendations.getState().requestRecommendations('item-2', { itemName: 'saw' });
    await second;
    // The slow first request now resolves, but must not clobber item-2's tray.
    resolveFirst(CTAS);
    await first;

    const state = useRecommendations.getState();
    expect(state.itemKey).toBe('item-2');
  });
});
