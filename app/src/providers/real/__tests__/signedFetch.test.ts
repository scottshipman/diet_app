jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      extra: {
        apiBaseUrl: 'https://example.execute-api.us-east-1.amazonaws.com/prod',
        identityPoolId: 'us-east-1:test-pool-id',
        awsRegion: 'us-east-1',
      },
    },
  },
}));

jest.mock('../cognitoCredentials', () => ({
  getUnauthenticatedCredentials: jest.fn().mockResolvedValue({
    accessKeyId: 'AKIAFAKE',
    secretAccessKey: 'secret',
    sessionToken: 'token',
  }),
}));

const mockSign = jest.fn();
jest.mock('@aws-sdk/signature-v4', () => ({
  SignatureV4: jest.fn().mockImplementation(() => ({ sign: mockSign })),
}));

import { signedGet, signedPost } from '../signedFetch';

describe('signedGet', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    mockSign.mockReset();
    mockSign.mockImplementation((request) =>
      Promise.resolve({ ...request, headers: { ...request.headers, authorization: 'AWS4-HMAC-SHA256 fake' } }),
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('builds the request URL against apiBaseUrl and appends query params', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as unknown as typeof fetch;

    await signedGet('/usda/search', { query: 'chicken breast' });

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe('https://example.execute-api.us-east-1.amazonaws.com/prod/usda/search?query=chicken+breast');
  });

  it('sends the signed authorization header returned by the signer', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as unknown as typeof fetch;

    await signedGet('/usda/food/12345');

    const [, options] = fetchMock.mock.calls[0];
    expect((options.headers as Record<string, string>).authorization).toBe('AWS4-HMAC-SHA256 fake');
  });

  it('returns the raw fetch Response for the caller to interpret', async () => {
    const fakeResponse = { ok: false, status: 404 };
    global.fetch = jest.fn().mockResolvedValue(fakeResponse) as unknown as typeof fetch;

    const result = await signedGet('/usda/food/999999');

    expect(result).toBe(fakeResponse);
  });
});

describe('signedPost', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    mockSign.mockReset();
    mockSign.mockImplementation((request) =>
      Promise.resolve({ ...request, headers: { ...request.headers, authorization: 'AWS4-HMAC-SHA256 fake' } }),
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('sends a JSON-stringified body and content-type header', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as unknown as typeof fetch;

    await signedPost('/explain', { kind: 'recipe_fit', facts: [] });

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://example.execute-api.us-east-1.amazonaws.com/prod/explain');
    expect(options.body).toBe(JSON.stringify({ kind: 'recipe_fit', facts: [] }));
    expect((options.headers as Record<string, string>)['content-type']).toBe('application/json');
  });

  it('signs the request before sending it', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as unknown as typeof fetch;

    await signedPost('/explain', { kind: 'tracker_recap', facts: [] });

    expect(mockSign).toHaveBeenCalledTimes(1);
    const [, options] = fetchMock.mock.calls[0];
    expect((options.headers as Record<string, string>).authorization).toBe('AWS4-HMAC-SHA256 fake');
  });
});
