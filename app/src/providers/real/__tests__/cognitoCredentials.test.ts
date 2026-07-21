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

import { _resetCognitoCredentialsCacheForTests, getUnauthenticatedCredentials } from '../cognitoCredentials';

const mockFetch = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(global as any).fetch = mockFetch;

function jsonResponse(body: unknown) {
  return { ok: true, json: async () => body };
}

describe('getUnauthenticatedCredentials', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    _resetCognitoCredentialsCacheForTests();
  });

  function mockHappyPath(overrides?: { expiration?: number }) {
    mockFetch.mockImplementation((_url: string, options: { headers: Record<string, string> }) => {
      const target = options.headers['X-Amz-Target'];
      if (target === 'AWSCognitoIdentityService.GetId') {
        return Promise.resolve(jsonResponse({ IdentityId: 'us-east-1:anon-identity-1' }));
      }
      return Promise.resolve(
        jsonResponse({
          Credentials: {
            AccessKeyId: 'AKIAFAKE',
            SecretKey: 'secret',
            SessionToken: 'token',
            Expiration: overrides?.expiration,
          },
        }),
      );
    });
  }

  it('resolves credentials via GetId then GetCredentialsForIdentity', async () => {
    mockHappyPath();

    const credentials = await getUnauthenticatedCredentials();

    expect(credentials).toEqual(
      expect.objectContaining({
        accessKeyId: 'AKIAFAKE',
        secretAccessKey: 'secret',
        sessionToken: 'token',
      }),
    );
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('caches credentials and identity across calls (no repeat network calls)', async () => {
    mockHappyPath({ expiration: (Date.now() + 3600_000) / 1000 });

    await getUnauthenticatedCredentials();
    await getUnauthenticatedCredentials();

    // GetId + GetCredentialsForIdentity once each, not twice.
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('refreshes credentials (but not identity) once near expiration', async () => {
    mockHappyPath({ expiration: (Date.now() + 1000) / 1000 }); // expires in 1s, under the refresh margin

    await getUnauthenticatedCredentials();
    await getUnauthenticatedCredentials();

    const getIdCalls = mockFetch.mock.calls.filter(
      ([, options]) => options.headers['X-Amz-Target'] === 'AWSCognitoIdentityService.GetId',
    );
    const credsCalls = mockFetch.mock.calls.filter(
      ([, options]) => options.headers['X-Amz-Target'] === 'AWSCognitoIdentityService.GetCredentialsForIdentity',
    );
    expect(getIdCalls).toHaveLength(1);
    expect(credsCalls).toHaveLength(2);
  });

  it('throws if GetId returns no IdentityId', async () => {
    mockFetch.mockResolvedValue(jsonResponse({}));

    await expect(getUnauthenticatedCredentials()).rejects.toThrow('GetId did not return an IdentityId');
  });

  it('throws on a non-OK response rather than fabricating credentials', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 400, text: async () => 'bad request' });

    await expect(getUnauthenticatedCredentials()).rejects.toThrow('Cognito Identity GetId failed: 400');
  });
});
