import * as SecureStore from 'expo-secure-store';

import { getDeviceId, __resetDeviceIdCacheForTests } from './deviceId';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

const mockSecureStore = SecureStore as jest.Mocked<typeof SecureStore>;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('getDeviceId', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __resetDeviceIdCacheForTests();
  });

  it('reuses a previously persisted id', async () => {
    mockSecureStore.getItemAsync.mockResolvedValue('existing-device-id');
    const id = await getDeviceId();
    expect(id).toBe('existing-device-id');
    expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();
  });

  it('generates and persists a UUID v4 on first use', async () => {
    mockSecureStore.getItemAsync.mockResolvedValue(null);
    const id = await getDeviceId();
    expect(id).toMatch(UUID_V4);
    expect(mockSecureStore.setItemAsync).toHaveBeenCalledWith(expect.any(String), id);
  });

  it('caches in memory so it is not regenerated within a session', async () => {
    mockSecureStore.getItemAsync.mockResolvedValue(null);
    const first = await getDeviceId();
    const second = await getDeviceId();
    expect(second).toBe(first);
    // Only the first call touches storage.
    expect(mockSecureStore.getItemAsync).toHaveBeenCalledTimes(1);
  });

  it('still returns an id when secure storage is unavailable', async () => {
    mockSecureStore.getItemAsync.mockRejectedValue(new Error('unsupported'));
    mockSecureStore.setItemAsync.mockRejectedValue(new Error('unsupported'));
    const id = await getDeviceId();
    expect(id).toMatch(UUID_V4);
  });
});
