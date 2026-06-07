import * as FileSystem from 'expo-file-system/legacy';
import { manipulateAsync } from 'expo-image-manipulator';

import { recognize } from './recognitionClient';

jest.mock('expo-file-system/legacy', () => ({
  EncodingType: { Base64: 'base64' },
  getInfoAsync: jest.fn(async () => ({ exists: true, size: 1024 })),
  readAsStringAsync: jest.fn(async () => 'BASE64DATA'),
}));

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  manipulateAsync: jest.fn(async () => ({ uri: 'file://resized.jpg', base64: 'RESIZED64' })),
}));

jest.mock('./deviceId', () => ({
  getDeviceId: jest.fn(async () => 'device-123'),
}));

const mockGetInfoAsync = FileSystem.getInfoAsync as jest.Mock;
const mockReadAsStringAsync = FileSystem.readAsStringAsync as jest.Mock;
const mockManipulateAsync = manipulateAsync as jest.Mock;

function jsonResponse(status: number, body: unknown) {
  return { status, json: async () => body } as unknown as Response;
}

const recognizedBody = {
  result: {
    recognized: true,
    suggestedName: 'Cordless Drill',
    category: 'tools',
    tags: ['power tool', 'cordless'],
    certainty: 0.91,
  },
};

describe('recognize', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetInfoAsync.mockResolvedValue({ exists: true, size: 1024 });
    mockReadAsStringAsync.mockResolvedValue('BASE64DATA');
    fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  it('returns recognized fields when certainty meets the threshold', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, recognizedBody));
    const outcome = await recognize('file://photo.jpg');
    expect(outcome).toEqual({
      kind: 'recognized',
      suggestedName: 'Cordless Drill',
      category: 'tools',
      tags: ['power tool', 'cordless'],
      certainty: 0.91,
    });
  });

  it('sends the required headers and JSON body', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, recognizedBody));
    await recognize('file://photo.jpg');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.nobssoftware.eu/organizer/v1/recognition/recognize');
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(init.headers['X-Device-Id']).toBe('device-123');
    expect(init.headers).toHaveProperty('X-App-Key');
    expect(JSON.parse(init.body)).toEqual({ image: 'BASE64DATA' });
  });

  it('treats below-threshold certainty as unrecognized', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, { result: { recognized: true, certainty: 0.5, tags: [] } }),
    );
    const outcome = await recognize('file://photo.jpg');
    expect(outcome).toEqual({ kind: 'unrecognized', certainty: 0.5 });
  });

  it('treats recognized:false as unrecognized', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, { result: { recognized: false, certainty: 0.3, tags: [] } }),
    );
    const outcome = await recognize('file://photo.jpg');
    expect(outcome).toEqual({ kind: 'unrecognized', certainty: 0.3 });
  });

  it('maps 429 to rate_limited without retrying', async () => {
    fetchMock.mockResolvedValue(jsonResponse(429, {}));
    const outcome = await recognize('file://photo.jpg');
    expect(outcome).toEqual({ kind: 'rate_limited' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('maps 401 to a non-retryable unauthorized failure', async () => {
    fetchMock.mockResolvedValue(jsonResponse(401, {}));
    const outcome = await recognize('file://photo.jpg');
    expect(outcome).toEqual({ kind: 'failed', reason: 'unauthorized' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('maps 400 to bad_request', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, {}));
    const outcome = await recognize('file://photo.jpg');
    expect(outcome).toEqual({ kind: 'failed', reason: 'bad_request' });
  });

  it('maps 413 to payload_too_large', async () => {
    fetchMock.mockResolvedValue(jsonResponse(413, {}));
    const outcome = await recognize('file://photo.jpg');
    expect(outcome).toEqual({ kind: 'failed', reason: 'payload_too_large' });
  });

  it('retries 502 with backoff then succeeds', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(502, {}))
      .mockResolvedValueOnce(jsonResponse(200, recognizedBody));
    const outcome = await recognize('file://photo.jpg');
    expect(outcome.kind).toBe('recognized');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('downscales images that exceed the size limit before sending', async () => {
    mockGetInfoAsync.mockResolvedValue({ exists: true, size: 20 * 1024 * 1024 });
    fetchMock.mockResolvedValue(jsonResponse(200, recognizedBody));
    await recognize('file://huge.jpg');
    expect(mockManipulateAsync).toHaveBeenCalled();
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({ image: 'RESIZED64' });
  });

  it('falls back to manual entry on network error', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    const outcome = await recognize('file://photo.jpg');
    expect(outcome).toEqual({ kind: 'failed', reason: 'network' });
  });
});
