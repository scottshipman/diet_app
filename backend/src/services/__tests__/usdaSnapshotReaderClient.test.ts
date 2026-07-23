const mockLambdaSend = jest.fn();
jest.mock('@aws-sdk/client-lambda', () => ({
  LambdaClient: jest.fn().mockImplementation(() => ({ send: mockLambdaSend })),
  InvokeCommand: jest.fn().mockImplementation((input) => input),
}));

import { invokeUsdaSnapshotReader } from '../usdaSnapshotReaderClient';

function payload(body: unknown) {
  return Buffer.from(JSON.stringify(body));
}

describe('invokeUsdaSnapshotReader', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('sends a RequestResponse invoke and returns the unwrapped result on success', async () => {
    mockLambdaSend.mockResolvedValueOnce({
      Payload: payload({ ok: true, result: [{ fdcId: 1, description: 'Milk (Generic)' }] }),
    });

    const result = await invokeUsdaSnapshotReader('diet-app-usda-snapshot-reader', {
      operation: 'search',
      query: 'milk',
    });

    expect(result).toEqual([{ fdcId: 1, description: 'Milk (Generic)' }]);
    const [command] = mockLambdaSend.mock.calls[0];
    expect(command.FunctionName).toBe('diet-app-usda-snapshot-reader');
    expect(command.InvocationType).toBe('RequestResponse');
    expect(JSON.parse(Buffer.from(command.Payload).toString('utf-8'))).toEqual({
      operation: 'search',
      query: 'milk',
    });
  });

  it('throws when the Lambda invocation itself errors (FunctionError set)', async () => {
    mockLambdaSend.mockResolvedValueOnce({
      FunctionError: 'Unhandled',
      Payload: payload({ errorMessage: 'boom' }),
    });

    await expect(
      invokeUsdaSnapshotReader('reader-fn', { operation: 'detail', fdcId: 1 }),
    ).rejects.toThrow('function error');
  });

  it('throws when the reader Lambda reports an application-level failure', async () => {
    mockLambdaSend.mockResolvedValueOnce({
      Payload: payload({ ok: false, message: 'USDA snapshot not mounted' }),
    });

    await expect(
      invokeUsdaSnapshotReader('reader-fn', { operation: 'search', query: 'milk' }),
    ).rejects.toThrow('USDA snapshot not mounted');
  });

  it('throws when the response has no payload at all', async () => {
    mockLambdaSend.mockResolvedValueOnce({});

    await expect(
      invokeUsdaSnapshotReader('reader-fn', { operation: 'search', query: 'milk' }),
    ).rejects.toThrow('empty payload');
  });
});
