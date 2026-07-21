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

const mockSend = jest.fn();
jest.mock('@aws-sdk/client-cognito-identity', () => ({
  CognitoIdentityClient: jest.fn().mockImplementation(() => ({ send: mockSend })),
  GetIdCommand: jest.fn().mockImplementation((input) => ({ __type: 'GetId', input })),
  GetCredentialsForIdentityCommand: jest
    .fn()
    .mockImplementation((input) => ({ __type: 'GetCredentialsForIdentity', input })),
}));

import { _resetCognitoCredentialsCacheForTests, getUnauthenticatedCredentials } from '../cognitoCredentials';

describe('getUnauthenticatedCredentials', () => {
  beforeEach(() => {
    mockSend.mockReset();
    _resetCognitoCredentialsCacheForTests();
  });

  function mockHappyPath(overrides?: { expiration?: Date }) {
    mockSend.mockImplementation((command: { __type: string }) => {
      if (command.__type === 'GetId') {
        return Promise.resolve({ IdentityId: 'us-east-1:anon-identity-1' });
      }
      return Promise.resolve({
        Credentials: {
          AccessKeyId: 'AKIAFAKE',
          SecretKey: 'secret',
          SessionToken: 'token',
          Expiration: overrides?.expiration,
        },
      });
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
    expect(mockSend).toHaveBeenCalledTimes(2);
  });

  it('caches credentials and identity across calls (no repeat network calls)', async () => {
    mockHappyPath({ expiration: new Date(Date.now() + 3600_000) });

    await getUnauthenticatedCredentials();
    await getUnauthenticatedCredentials();

    // GetId + GetCredentialsForIdentity once each, not twice.
    expect(mockSend).toHaveBeenCalledTimes(2);
  });

  it('refreshes credentials (but not identity) once near expiration', async () => {
    mockHappyPath({ expiration: new Date(Date.now() + 1000) }); // expires in 1s, under the refresh margin

    await getUnauthenticatedCredentials();
    await getUnauthenticatedCredentials();

    const getIdCalls = mockSend.mock.calls.filter(([cmd]) => cmd.__type === 'GetId');
    const credsCalls = mockSend.mock.calls.filter(([cmd]) => cmd.__type === 'GetCredentialsForIdentity');
    expect(getIdCalls).toHaveLength(1);
    expect(credsCalls).toHaveLength(2);
  });

  it('throws if GetId returns no IdentityId', async () => {
    mockSend.mockResolvedValue({});

    await expect(getUnauthenticatedCredentials()).rejects.toThrow('GetId did not return an IdentityId');
  });
});
