describe('appConfig', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('expo-constants');
  });

  it('reads apiBaseUrl/identityPoolId/awsRegion from expo.extra', () => {
    jest.doMock('expo-constants', () => ({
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

    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { appConfig } = require('../config');

    expect(appConfig).toEqual({
      apiBaseUrl: 'https://example.execute-api.us-east-1.amazonaws.com/prod',
      identityPoolId: 'us-east-1:test-pool-id',
      awsRegion: 'us-east-1',
    });
  });

  it('throws a clear error when expo.extra config is missing', () => {
    jest.doMock('expo-constants', () => ({
      __esModule: true,
      default: { expoConfig: { extra: {} } },
    }));

    expect(() => {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      require('../config');
    }).toThrow(/Missing app\.json expo\.extra config/);
  });
});
