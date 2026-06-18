import * as Updates from 'expo-updates';

import { checkForOtaUpdate } from './otaUpdates';

jest.mock('expo-updates', () => ({
  isEnabled: true,
  runtimeVersion: '1.0.0',
  channel: 'production',
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
}));

const mockUpdates = Updates as jest.Mocked<typeof Updates> & {
  isEnabled: boolean;
};
const mockCheck = Updates.checkForUpdateAsync as jest.Mock;
const mockFetch = Updates.fetchUpdateAsync as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  (mockUpdates as { isEnabled: boolean }).isEnabled = true;
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('checkForOtaUpdate', () => {
  it('skips entirely when updates are not enabled (dev client / Expo Go)', async () => {
    (mockUpdates as { isEnabled: boolean }).isEnabled = false;

    await checkForOtaUpdate();

    expect(mockCheck).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('does not download when no update is available', async () => {
    mockCheck.mockResolvedValue({ isAvailable: false });

    await checkForOtaUpdate();

    expect(mockCheck).toHaveBeenCalledTimes(1);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('downloads in the background when an update is available', async () => {
    mockCheck.mockResolvedValue({ isAvailable: true });
    mockFetch.mockResolvedValue({ isNew: true });

    await checkForOtaUpdate();

    expect(mockCheck).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('fetches a server-issued roll back to embedded directive', async () => {
    mockCheck.mockResolvedValue({ isAvailable: false, isRollBackToEmbedded: true });
    mockFetch.mockResolvedValue({ isNew: false, isRollBackToEmbedded: true });

    await checkForOtaUpdate();

    expect(mockCheck).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('never rejects when the check fails (offline / server error)', async () => {
    mockCheck.mockRejectedValue(new Error('network down'));

    await expect(checkForOtaUpdate()).resolves.toBeUndefined();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('never rejects when the download fails', async () => {
    mockCheck.mockResolvedValue({ isAvailable: true });
    mockFetch.mockRejectedValue(new Error('download failed'));

    await expect(checkForOtaUpdate()).resolves.toBeUndefined();
  });
});
