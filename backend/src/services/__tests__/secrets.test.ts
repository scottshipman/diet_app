jest.mock('@aws-sdk/client-secrets-manager', () => {
  const send = jest.fn();
  return {
    SecretsManagerClient: jest.fn().mockImplementation(() => ({ send })),
    GetSecretValueCommand: jest.fn().mockImplementation((input) => ({ __type: 'GetSecretValue', input })),
    __mockSend: send,
  };
});

/** `cached` in secrets.ts is module-scoped, so each test needs a fresh
 * module registry (jest.resetModules()) -- and since that re-invokes the
 * mock factory above too, the mocked `send` fn must be grabbed fresh
 * *after* resetModules, in the same require cycle as `secrets.ts` itself,
 * rather than once at file scope. */
function loadSecretsModule() {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mockSend: jest.Mock = require('@aws-sdk/client-secrets-manager').__mockSend;
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { getApiKeys } = require('../secrets');
  return { getApiKeys, mockSend };
}

describe('getApiKeys', () => {
  beforeEach(() => {
    process.env.API_KEYS_SECRET_ARN = 'arn:aws:secretsmanager:us-east-1:123456789012:secret:test';
  });

  it('returns the parsed keys when the secret is well-formed (empty Edamam/Spoonacular placeholders allowed)', async () => {
    const { getApiKeys, mockSend } = loadSecretsModule();
    mockSend.mockResolvedValue({
      SecretString: JSON.stringify({ USDA_FDC_API_KEY: 'real-key', EDAMAM_API_KEY: '', SPOONACULAR_API_KEY: '' }),
    });

    const keys = await getApiKeys();

    expect(keys).toEqual({ USDA_FDC_API_KEY: 'real-key', EDAMAM_API_KEY: '', SPOONACULAR_API_KEY: '' });
  });

  it('throws rather than silently caching a missing USDA_FDC_API_KEY', async () => {
    const { getApiKeys, mockSend } = loadSecretsModule();
    mockSend.mockResolvedValue({
      SecretString: JSON.stringify({ EDAMAM_API_KEY: '', SPOONACULAR_API_KEY: '' }),
    });

    await expect(getApiKeys()).rejects.toThrow('missing a non-empty USDA_FDC_API_KEY');
  });

  it('throws rather than silently caching an empty USDA_FDC_API_KEY', async () => {
    const { getApiKeys, mockSend } = loadSecretsModule();
    mockSend.mockResolvedValue({
      SecretString: JSON.stringify({ USDA_FDC_API_KEY: '', EDAMAM_API_KEY: '', SPOONACULAR_API_KEY: '' }),
    });

    await expect(getApiKeys()).rejects.toThrow('missing a non-empty USDA_FDC_API_KEY');
  });

  it('throws when the secret is not a JSON object (e.g. a bare string)', async () => {
    const { getApiKeys, mockSend } = loadSecretsModule();
    mockSend.mockResolvedValue({ SecretString: JSON.stringify('not-an-object') });

    await expect(getApiKeys()).rejects.toThrow('not a JSON object');
  });

  it('throws when EDAMAM_API_KEY/SPOONACULAR_API_KEY are the wrong type', async () => {
    const { getApiKeys, mockSend } = loadSecretsModule();
    mockSend.mockResolvedValue({
      SecretString: JSON.stringify({ USDA_FDC_API_KEY: 'real-key', EDAMAM_API_KEY: 123, SPOONACULAR_API_KEY: null }),
    });

    await expect(getApiKeys()).rejects.toThrow('malformed EDAMAM_API_KEY/SPOONACULAR_API_KEY');
  });

  it('throws when the secret has no SecretString', async () => {
    const { getApiKeys, mockSend } = loadSecretsModule();
    mockSend.mockResolvedValue({});

    await expect(getApiKeys()).rejects.toThrow('Secret has no SecretString');
  });

  it('throws when API_KEYS_SECRET_ARN is not set', async () => {
    delete process.env.API_KEYS_SECRET_ARN;
    const { getApiKeys } = loadSecretsModule();

    await expect(getApiKeys()).rejects.toThrow('API_KEYS_SECRET_ARN is not set');
  });

  it('caches across calls within the same module instance (only calls Secrets Manager once)', async () => {
    const { getApiKeys, mockSend } = loadSecretsModule();
    mockSend.mockResolvedValue({
      SecretString: JSON.stringify({ USDA_FDC_API_KEY: 'real-key', EDAMAM_API_KEY: '', SPOONACULAR_API_KEY: '' }),
    });

    await getApiKeys();
    await getApiKeys();

    expect(mockSend).toHaveBeenCalledTimes(1);
  });
});
