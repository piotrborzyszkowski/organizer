import { fetchRecommendations, parseRecommendations } from './recommendationsClient';

jest.mock('../recognition', () => ({
  getDeviceId: jest.fn(async () => 'device-123'),
}));

function jsonResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

const okBody = {
  items: [
    { label: 'Need dewalt battery?', url: 'https://www.amazon.com/s?k=dewalt+battery' },
    { label: 'Need screws?', url: 'https://www.amazon.com/s?k=screws' },
  ],
};

describe('parseRecommendations', () => {
  it('returns validated CTAs from an items array', () => {
    expect(parseRecommendations(okBody)).toEqual(okBody.items);
  });

  it('also accepts a ctas array alias', () => {
    expect(parseRecommendations({ ctas: okBody.items })).toEqual(okBody.items);
  });

  it('drops entries with blank labels or unsafe URLs', () => {
    const result = parseRecommendations({
      items: [
        { label: '   ', url: 'https://ok.com' },
        { label: 'No url' },
        { label: 'Bad scheme', url: 'javascript:alert(1)' },
        { label: 'Relative', url: '/local/path' },
        { label: 'Good', url: 'http://example.com/x' },
      ],
    });
    expect(result).toEqual([{ label: 'Good', url: 'http://example.com/x' }]);
  });

  it('caps the list at 3 CTAs', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({
      label: `Item ${i}`,
      url: `https://example.com/${i}`,
    }));
    expect(parseRecommendations({ items: many })).toHaveLength(3);
  });

  it('returns an empty list when the array is missing', () => {
    expect(parseRecommendations({})).toEqual([]);
    expect(parseRecommendations(null)).toEqual([]);
  });
});

describe('fetchRecommendations', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  it('returns validated CTAs on a 200 response', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, okBody));
    const ctas = await fetchRecommendations({ itemName: 'dewalt drill' });
    expect(ctas).toEqual(okBody.items);
  });

  it('posts only supported v1 fields, with device + app headers, to the finalized endpoint', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, okBody));
    await fetchRecommendations({
      itemName: '  dewalt drill  ',
      category: 'tools',
      tags: ['battery'],
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.nobssoftware.eu/v1/organizer/accessory-suggestions');
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(init.headers).toHaveProperty('X-App-Key');
    expect(init.headers['X-Device-Id']).toBe('device-123');
    expect(JSON.parse(init.body)).toEqual({
      itemName: 'dewalt drill',
      category: 'tools',
      tags: ['battery'],
    });
  });

  it('does not send reserved locale/marketplace fields', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, okBody));
    await fetchRecommendations({ itemName: 'drill' });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).not.toHaveProperty('locale');
    expect(body).not.toHaveProperty('marketplace');
  });

  it('treats 403 feature_disabled as a clean no-op (no tray, no error)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(403, { code: 'feature_disabled' }));
    expect(await fetchRecommendations({ itemName: 'drill' })).toEqual([]);
  });

  it('returns an empty list on 502 upstream_error', async () => {
    fetchMock.mockResolvedValue(jsonResponse(502, { code: 'upstream_error' }));
    expect(await fetchRecommendations({ itemName: 'drill' })).toEqual([]);
  });

  it('returns an empty list on 400/401/429 failures', async () => {
    for (const status of [400, 401, 429]) {
      fetchMock.mockResolvedValue(jsonResponse(status, {}));
      expect(await fetchRecommendations({ itemName: 'drill' })).toEqual([]);
    }
  });

  it('returns an empty list on a server error', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500, {}));
    expect(await fetchRecommendations({ itemName: 'drill' })).toEqual([]);
  });

  it('returns an empty list on a network error', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    expect(await fetchRecommendations({ itemName: 'drill' })).toEqual([]);
  });

  it('does not call the network for a blank item name', async () => {
    expect(await fetchRecommendations({ itemName: '   ' })).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns an empty list when the response carries no usable CTAs', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { items: [] }));
    expect(await fetchRecommendations({ itemName: 'drill' })).toEqual([]);
  });
});
