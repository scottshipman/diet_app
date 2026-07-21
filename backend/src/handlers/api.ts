import type { APIGatewayProxyHandler, APIGatewayProxyResult } from 'aws-lambda';
import { getApiKeys } from '../services/secrets';
import { getUsdaFoodDetail, searchUsdaFoods } from '../services/usdaClient';

function json(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

/**
 * Single Lambda behind API Gateway, routed by `event.resource` — mirrors
 * the Phase 0 placeholder's /health route rather than pulling in a router
 * dependency this app's tiny, fixed route count doesn't need.
 *
 * Never logs request/response bodies — only the route and a bare error
 * message, per the architecture doc's "no PII/health-data fields in
 * backend logs" observability requirement. This proxy never sees medical
 * history/symptom/tracker data anyway (it only ever handles food lookups),
 * but the discipline is kept here too since it's the one place a future
 * route change could accidentally introduce that risk.
 */
export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    switch (event.resource) {
      case '/health':
        return json(200, { status: 'ok' });

      case '/usda/search': {
        const query = event.queryStringParameters?.query?.trim();
        if (!query) {
          return json(400, { message: 'Missing required query parameter: query' });
        }
        const { USDA_FDC_API_KEY } = await getApiKeys();
        const results = await searchUsdaFoods(query, USDA_FDC_API_KEY);
        return json(200, { results });
      }

      case '/usda/food/{fdcId}': {
        const fdcIdParam = event.pathParameters?.fdcId;
        const fdcId = fdcIdParam ? Number(fdcIdParam) : NaN;
        if (!Number.isFinite(fdcId)) {
          return json(400, { message: 'fdcId must be a number' });
        }
        const { USDA_FDC_API_KEY } = await getApiKeys();
        const food = await getUsdaFoodDetail(fdcId, USDA_FDC_API_KEY);
        if (!food) {
          return json(404, { message: `No food found for fdcId ${fdcId}` });
        }
        return json(200, food);
      }

      default:
        return json(404, { message: `Unknown route: ${event.resource}` });
    }
  } catch (error) {
    console.error('Handler error', {
      resource: event.resource,
      error: error instanceof Error ? error.message : String(error),
    });
    return json(502, { message: 'Upstream error' });
  }
};
