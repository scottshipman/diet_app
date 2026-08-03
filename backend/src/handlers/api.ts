import type { APIGatewayProxyHandler, APIGatewayProxyResult } from 'aws-lambda';
import { getApiKeys } from '../services/secrets';
import { getUsdaFoodDetail, searchUsdaFoods } from '../services/usdaClient';
import { explainWithBedrock } from '../services/bedrockExplain';
import { suggestWithBedrock } from '../services/bedrockSuggest';
import { parseExplanationRequest, parseMealSuggestionRequest } from '../services/validateRequest';

function json(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      // Blocks MIME-sniffing (irrelevant to a JSON API in practice, but
      // free and standard). 'no-store' matters for real content here --
      // /explain and /suggest responses carry a per-user AI narration of
      // their own health/nutrition data, and nothing in this API is safe
      // to cache at any intermediary.
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(body),
  };
}

/** Generous relative to the field-length/count caps in validateRequest.ts
 * (their combined worst case is well under this) -- a cheap early reject
 * for a grossly oversized body before spending CPU on JSON.parse, on top
 * of API Gateway's own 10MB hard ceiling. */
const MAX_REQUEST_BODY_BYTES = 1024 * 1024;

function isBodyTooLarge(body: string | null): boolean {
  return body !== null && Buffer.byteLength(body, 'utf8') > MAX_REQUEST_BODY_BYTES;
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

      case '/config': {
        // Notifications' plan-gap drip schedule (days-since-last-plan
        // thresholds) — a plain env var, not a Secrets Manager secret,
        // since these numbers aren't sensitive (owner-confirmed
        // 2026-07-24). Changed via `aws lambda update-function-
        // configuration`, no app rebuild needed. The client bundles its
        // own [2,5,7,14] default and only overrides it when this route is
        // reachable — see app/src/providers/real/remoteNotificationConfig.ts.
        const dripScheduleDays = JSON.parse(process.env.DRIP_SCHEDULE_DAYS ?? '[2,5,7,14]');
        return json(200, { dripScheduleDays });
      }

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

      case '/explain': {
        if (isBodyTooLarge(event.body)) {
          return json(413, { message: 'Request body too large' });
        }
        let parsed: unknown;
        try {
          parsed = event.body ? JSON.parse(event.body) : null;
        } catch {
          return json(400, { message: 'Request body must be valid JSON' });
        }
        const request = parseExplanationRequest(parsed);
        if (!request) {
          return json(400, {
            message:
              'Body must include kind ("recipe_fit" | "tracker_recap") and a facts array within field-length/count limits',
          });
        }

        const modelId = process.env.EXPLAIN_MODEL_ID;
        const guardrailId = process.env.GUARDRAIL_ID;
        const guardrailVersion = process.env.GUARDRAIL_VERSION;
        if (!modelId || !guardrailId || !guardrailVersion) {
          throw new Error('Missing EXPLAIN_MODEL_ID/GUARDRAIL_ID/GUARDRAIL_VERSION environment configuration');
        }

        const explanation = await explainWithBedrock(request, {
          modelId,
          guardrailId,
          guardrailVersion,
        });
        return json(200, { explanation });
      }

      case '/suggest': {
        if (isBodyTooLarge(event.body)) {
          return json(413, { message: 'Request body too large' });
        }
        let parsed: unknown;
        try {
          parsed = event.body ? JSON.parse(event.body) : null;
        } catch {
          return json(400, { message: 'Request body must be valid JSON' });
        }
        const request = parseMealSuggestionRequest(parsed);
        if (!request) {
          return json(400, {
            message: 'Body must include a query string and a candidates array within field-length/count limits',
          });
        }

        // Same model as /explain (Claude Haiku 4.5) — owner's explicit
        // choice for both, so one shared env var rather than a duplicate
        // that would always hold the same value.
        const modelId = process.env.EXPLAIN_MODEL_ID;
        const guardrailId = process.env.GUARDRAIL_ID;
        const guardrailVersion = process.env.GUARDRAIL_VERSION;
        if (!modelId || !guardrailId || !guardrailVersion) {
          throw new Error('Missing EXPLAIN_MODEL_ID/GUARDRAIL_ID/GUARDRAIL_VERSION environment configuration');
        }

        const picks = await suggestWithBedrock(request, {
          modelId,
          guardrailId,
          guardrailVersion,
        });
        return json(200, { picks });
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
