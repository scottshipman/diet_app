import type { APIGatewayProxyEvent } from 'aws-lambda';

jest.mock('../../services/secrets', () => ({
  getApiKeys: jest.fn(),
}));
jest.mock('../../services/usdaClient', () => ({
  searchUsdaFoods: jest.fn(),
  getUsdaFoodDetail: jest.fn(),
}));
jest.mock('../../services/bedrockExplain', () => ({
  explainWithBedrock: jest.fn(),
}));
jest.mock('../../services/bedrockSuggest', () => ({
  suggestWithBedrock: jest.fn(),
}));

import { getApiKeys } from '../../services/secrets';
import { getUsdaFoodDetail, searchUsdaFoods } from '../../services/usdaClient';
import { explainWithBedrock } from '../../services/bedrockExplain';
import { suggestWithBedrock } from '../../services/bedrockSuggest';
import { handler } from '../api';

const mockedGetApiKeys = getApiKeys as jest.Mock;
const mockedSearch = searchUsdaFoods as jest.Mock;
const mockedGetDetail = getUsdaFoodDetail as jest.Mock;
const mockedExplain = explainWithBedrock as jest.Mock;
const mockedSuggest = suggestWithBedrock as jest.Mock;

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
  const originalEnv = process.env;

  beforeEach(() => {
    mockedGetApiKeys.mockReset();
    mockedSearch.mockReset();
    mockedGetDetail.mockReset();
    mockedExplain.mockReset();
    mockedSuggest.mockReset();
    mockedGetApiKeys.mockResolvedValue({ USDA_FDC_API_KEY: 'test-key' });
    process.env = {
      ...originalEnv,
      EXPLAIN_MODEL_ID: 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
      GUARDRAIL_ID: 'gr-123',
      GUARDRAIL_VERSION: 'DRAFT',
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('/health returns ok without touching secrets or USDA', async () => {
    const result = await handler(buildEvent({ resource: '/health' }), {} as never, {} as never);

    expect(JSON.parse((result as { body: string }).body)).toEqual({ status: 'ok' });
    expect(mockedGetApiKeys).not.toHaveBeenCalled();
  });

  it('/config returns the drip schedule from DRIP_SCHEDULE_DAYS', async () => {
    process.env.DRIP_SCHEDULE_DAYS = '[2,5,7,10]';

    const result = await handler(buildEvent({ resource: '/config' }), {} as never, {} as never);

    expect(JSON.parse((result as { body: string }).body)).toEqual({ dripScheduleDays: [2, 5, 7, 10] });
    expect(mockedGetApiKeys).not.toHaveBeenCalled();
  });

  it('/config falls back to [2,5,7,14] when DRIP_SCHEDULE_DAYS is unset', async () => {
    delete process.env.DRIP_SCHEDULE_DAYS;

    const result = await handler(buildEvent({ resource: '/config' }), {} as never, {} as never);

    expect(JSON.parse((result as { body: string }).body)).toEqual({ dripScheduleDays: [2, 5, 7, 14] });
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

  it('/explain rejects a request body over the size cap without attempting to parse it', async () => {
    const oversizedBody = JSON.stringify({ kind: 'recipe_fit', facts: [], padding: 'x'.repeat(1024 * 1024 + 1) });

    const result = await handler(
      buildEvent({ resource: '/explain', httpMethod: 'POST', body: oversizedBody }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(413);
    expect(mockedExplain).not.toHaveBeenCalled();
  });

  it('/explain rejects a missing/invalid body', async () => {
    const result = await handler(buildEvent({ resource: '/explain', httpMethod: 'POST', body: null }), {} as never, {} as never);

    expect((result as { statusCode: number }).statusCode).toBe(400);
    expect(mockedExplain).not.toHaveBeenCalled();
  });

  it('/explain rejects an invalid kind', async () => {
    const result = await handler(
      buildEvent({ resource: '/explain', httpMethod: 'POST', body: JSON.stringify({ kind: 'nonsense', facts: [] }) }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(400);
    expect(mockedExplain).not.toHaveBeenCalled();
  });

  it('/explain rejects a fact with an invalid evidenceStrength', async () => {
    const result = await handler(
      buildEvent({
        resource: '/explain',
        httpMethod: 'POST',
        body: JSON.stringify({
          kind: 'recipe_fit',
          facts: [{ label: 'Hypertension', status: 'fits', detail: '400mg', evidenceStrength: 'definitely' }],
        }),
      }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(400);
    expect(mockedExplain).not.toHaveBeenCalled();
  });

  it('/explain rejects an oversized facts array (cost/prompt-injection guard)', async () => {
    const facts = Array.from({ length: 51 }, (_, i) => ({
      label: `Fact ${i}`,
      status: 'fits',
      detail: 'detail',
      evidenceStrength: 'strong',
    }));

    const result = await handler(
      buildEvent({ resource: '/explain', httpMethod: 'POST', body: JSON.stringify({ kind: 'recipe_fit', facts }) }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(400);
    expect(mockedExplain).not.toHaveBeenCalled();
  });

  it('/explain rejects a fact label longer than the field cap', async () => {
    const result = await handler(
      buildEvent({
        resource: '/explain',
        httpMethod: 'POST',
        body: JSON.stringify({
          kind: 'recipe_fit',
          facts: [{ label: 'x'.repeat(201), status: 'fits', detail: '400mg', evidenceStrength: 'strong' }],
        }),
      }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(400);
    expect(mockedExplain).not.toHaveBeenCalled();
  });

  it('/explain calls explainWithBedrock with the model/guardrail config from env and returns the explanation', async () => {
    mockedExplain.mockResolvedValue('This fits your sodium limit.');
    const requestBody = { kind: 'recipe_fit', facts: [{ label: 'Hypertension', status: 'fits', detail: '400mg', evidenceStrength: 'strong' }] };

    const result = await handler(
      buildEvent({ resource: '/explain', httpMethod: 'POST', body: JSON.stringify(requestBody) }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(200);
    expect(JSON.parse((result as { body: string }).body)).toEqual({ explanation: 'This fits your sodium limit.' });
    expect(mockedExplain).toHaveBeenCalledWith(requestBody, {
      modelId: 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
      guardrailId: 'gr-123',
      guardrailVersion: 'DRAFT',
    });
  });

  it('/explain returns 502 without leaking details when Bedrock fails', async () => {
    mockedExplain.mockRejectedValue(new Error('boom'));
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const result = await handler(
      buildEvent({ resource: '/explain', httpMethod: 'POST', body: JSON.stringify({ kind: 'recipe_fit', facts: [] }) }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(502);
    expect(JSON.parse((result as { body: string }).body)).toEqual({ message: 'Upstream error' });
    consoleErrorSpy.mockRestore();
  });

  it('/suggest rejects a request body over the size cap without attempting to parse it', async () => {
    const oversizedBody = JSON.stringify({ query: 'dinner', candidates: [], padding: 'x'.repeat(1024 * 1024 + 1) });

    const result = await handler(
      buildEvent({ resource: '/suggest', httpMethod: 'POST', body: oversizedBody }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(413);
    expect(mockedSuggest).not.toHaveBeenCalled();
  });

  it('/suggest rejects a missing/invalid body', async () => {
    const result = await handler(buildEvent({ resource: '/suggest', httpMethod: 'POST', body: null }), {} as never, {} as never);

    expect((result as { statusCode: number }).statusCode).toBe(400);
    expect(mockedSuggest).not.toHaveBeenCalled();
  });

  it('/suggest rejects a body missing candidates', async () => {
    const result = await handler(
      buildEvent({ resource: '/suggest', httpMethod: 'POST', body: JSON.stringify({ query: 'dinner' }) }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(400);
    expect(mockedSuggest).not.toHaveBeenCalled();
  });

  it('/suggest rejects a candidate with an invalid mealType', async () => {
    const result = await handler(
      buildEvent({
        resource: '/suggest',
        httpMethod: 'POST',
        body: JSON.stringify({
          query: 'dinner',
          candidates: [
            { id: 'soup', name: 'Soup', mealType: 'brunch', description: '', facts: [], timeBand: '30_to_60', equipment: [] },
          ],
        }),
      }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(400);
    expect(mockedSuggest).not.toHaveBeenCalled();
  });

  it('/suggest rejects a candidate with an invalid equipment id', async () => {
    const result = await handler(
      buildEvent({
        resource: '/suggest',
        httpMethod: 'POST',
        body: JSON.stringify({
          query: 'dinner',
          candidates: [
            {
              id: 'soup',
              name: 'Soup',
              mealType: 'lunch',
              description: '',
              facts: [],
              timeBand: '30_to_60',
              equipment: ['sous_vide_machine'],
            },
          ],
        }),
      }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(400);
    expect(mockedSuggest).not.toHaveBeenCalled();
  });

  it('/suggest rejects an oversized candidates array', async () => {
    const candidates = Array.from({ length: 21 }, (_, i) => ({
      id: `soup-${i}`,
      name: 'Soup',
      mealType: 'lunch',
      description: '',
      facts: [],
      timeBand: '30_to_60',
      equipment: [],
    }));

    const result = await handler(
      buildEvent({ resource: '/suggest', httpMethod: 'POST', body: JSON.stringify({ query: 'dinner', candidates }) }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(400);
    expect(mockedSuggest).not.toHaveBeenCalled();
  });

  it('/suggest rejects a query string longer than the field cap', async () => {
    const result = await handler(
      buildEvent({
        resource: '/suggest',
        httpMethod: 'POST',
        body: JSON.stringify({ query: 'x'.repeat(501), candidates: [] }),
      }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(400);
    expect(mockedSuggest).not.toHaveBeenCalled();
  });

  it('/suggest calls suggestWithBedrock with the shared model/guardrail config and returns the picks', async () => {
    mockedSuggest.mockResolvedValue([{ recipeId: 'low-sodium-chicken-soup', reason: 'Low in sodium.' }]);
    const requestBody = { query: 'something low sodium for dinner', candidates: [{ id: 'low-sodium-chicken-soup', name: 'Soup', mealType: 'lunch', description: '', facts: [], timeBand: '30_to_60', equipment: [] }] };

    const result = await handler(
      buildEvent({ resource: '/suggest', httpMethod: 'POST', body: JSON.stringify(requestBody) }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(200);
    expect(JSON.parse((result as { body: string }).body)).toEqual({
      picks: [{ recipeId: 'low-sodium-chicken-soup', reason: 'Low in sodium.' }],
    });
    expect(mockedSuggest).toHaveBeenCalledWith(requestBody, {
      modelId: 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
      guardrailId: 'gr-123',
      guardrailVersion: 'DRAFT',
    });
  });

  it('/suggest returns 502 without leaking details when Bedrock fails', async () => {
    mockedSuggest.mockRejectedValue(new Error('boom'));
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const result = await handler(
      buildEvent({ resource: '/suggest', httpMethod: 'POST', body: JSON.stringify({ query: 'dinner', candidates: [] }) }),
      {} as never,
      {} as never,
    );

    expect((result as { statusCode: number }).statusCode).toBe(502);
    expect(JSON.parse((result as { body: string }).body)).toEqual({ message: 'Upstream error' });
    consoleErrorSpy.mockRestore();
  });

  it('returns 404 for an unrecognized route', async () => {
    const result = await handler(buildEvent({ resource: '/nope' }), {} as never, {} as never);
    expect((result as { statusCode: number }).statusCode).toBe(404);
  });

  it('every response carries X-Content-Type-Options and Cache-Control: no-store', async () => {
    const result = await handler(buildEvent({ resource: '/health' }), {} as never, {} as never);

    expect((result as { headers: Record<string, string> }).headers).toMatchObject({
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    });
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
