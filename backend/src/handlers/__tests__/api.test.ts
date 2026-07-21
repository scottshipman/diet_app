import type { APIGatewayProxyEvent } from 'aws-lambda';

jest.mock('../../services/secrets', () => ({
  getApiKeys: jest.fn(),
}));
jest.mock('../../services/usdaClient', () => ({
  searchUsdaFoods: jest.fn(),
  getUsdaFoodDetail: jest.fn(),
}));

import { getApiKeys } from '../../services/secrets';
import { getUsdaFoodDetail, searchUsdaFoods } from '../../services/usdaClient';
import { handler } from '../api';

const mockedGetApiKeys = getApiKeys as jest.Mock;
const mockedSearch = searchUsdaFoods as jest.Mock;
const mockedGetDetail = getUsdaFoodDetail as jest.Mock;

function buildEvent(overrides: Partial<APIGatewayProxyEvent>): APIGatewayProxyEvent {
  return {
    resource: '/health',
    path: '/health',
    httpMethod: 'GET',
    headers: {},
    multiValueHeaders: {},
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    pathParameters: null,
    stageVariables: null,
    requestContext: {} as APIGatewayProxyEvent['requestContext'],
    body: null,
    isBase64Encoded: false,
    ...overrides,
  };
}

describe('api handler', () => {
  beforeEach(() => {
    mockedGetApiKeys.mockReset();
    mockedSearch.mockReset();
    mockedGetDetail.mockReset();
    mockedGetApiKeys.mockResolvedValue({ USDA_FDC_API_KEY: 'test-key' });
  });

  it('/health returns ok without touching secrets or USDA', async () => {
    const result = await handler(buildEvent({ resource: '/health' }), {} as never, {} as never);

    expect(JSON.parse((result as { body: string }).body)).toEqual({ status: 'ok' });
    expect(mockedGetApiKeys).not.toHaveBeenCalled();
  });

  it('/usda/search requires a query parameter', async () => {
    const result = await handler(
      buildEvent({ resource: '/usda/search', queryStringParameters: null }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(400);
    expect(mockedSearch).not.toHaveBeenCalled();
  });

  it('/usda/search returns results for a valid query', async () => {
    mockedSearch.mockResolvedValue([{ fdcId: 1, description: 'Test Food' }]);

    const result = await handler(
      buildEvent({ resource: '/usda/search', queryStringParameters: { query: 'chicken' } }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(200);
    expect(JSON.parse((result as { body: string }).body)).toEqual({
      results: [{ fdcId: 1, description: 'Test Food' }],
    });
    expect(mockedSearch).toHaveBeenCalledWith('chicken', 'test-key');
  });

  it('/usda/food/{fdcId} rejects a non-numeric fdcId', async () => {
    const result = await handler(
      buildEvent({ resource: '/usda/food/{fdcId}', pathParameters: { fdcId: 'not-a-number' } }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(400);
    expect(mockedGetDetail).not.toHaveBeenCalled();
  });

  it('/usda/food/{fdcId} returns 404 when USDA has no match', async () => {
    mockedGetDetail.mockResolvedValue(null);

    const result = await handler(
      buildEvent({ resource: '/usda/food/{fdcId}', pathParameters: { fdcId: '999999' } }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(404);
  });

  it('/usda/food/{fdcId} returns the food on success', async () => {
    mockedGetDetail.mockResolvedValue({ fdcId: 42, description: 'Test', profile: {} });

    const result = await handler(
      buildEvent({ resource: '/usda/food/{fdcId}', pathParameters: { fdcId: '42' } }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(200);
    expect(mockedGetDetail).toHaveBeenCalledWith(42, 'test-key');
  });

  it('returns 404 for an unrecognized route', async () => {
    const result = await handler(buildEvent({ resource: '/nope' }), {} as never, {} as never);
    expect((result as { statusCode: number }).statusCode).toBe(404);
  });

  it('returns 502 and does not leak error details when USDA fails', async () => {
    mockedSearch.mockRejectedValue(new Error('boom'));
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const result = await handler(
      buildEvent({ resource: '/usda/search', queryStringParameters: { query: 'chicken' } }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(502);
    expect(JSON.parse((result as { body: string }).body)).toEqual({ message: 'Upstream error' });
    consoleErrorSpy.mockRestore();
  });
});
