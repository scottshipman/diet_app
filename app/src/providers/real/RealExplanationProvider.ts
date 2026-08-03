import { isGrounded } from '../../engine/groundingCheck';
import type { ExplanationProvider, ExplanationRequest } from '../ExplanationProvider';
import { signedPost } from './signedFetch';
import { isExplainResponse } from './validateResponse';

/**
 * Real Bedrock-backed implementation (Phase 7) — calls the Phase 6 backend's
 * /explain route via a Cognito-signed request. Two independent safety nets
 * sit between Bedrock's raw output and the caller:
 *  1. The backend's Bedrock Guardrail (Phase 6) blocks diagnostic/treatment
 *     and symptom-causal-claim content server-side.
 *  2. `isGrounded` (client-side) rejects any output that cites a number not
 *     present in the facts this exact request sent — the PRD's grounding
 *     test harness, applied at runtime, not just in tests.
 * Either safety net tripping, or the network call itself failing, throws —
 * per the owner's confirmed "silently fall back to facts-only" decision,
 * callers catch this and simply don't render a narration, rather than
 * showing an error state.
 *
 * Cached in memory per unique request (owner-confirmed: automatic-on-view,
 * cached-per-input) — a stable JSON.stringify of the request is a safe
 * cache key here since callers always build the facts array in a
 * consistent order.
 */
export class RealExplanationProvider implements ExplanationProvider {
  private readonly cache = new Map<string, string>();

  async explain(request: ExplanationRequest): Promise<string> {
    const cacheKey = JSON.stringify(request);
    const cached = this.cache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    const response = await signedPost('/explain', request);
    if (!response.ok) {
      throw new Error(`Explanation request failed: ${response.status}`);
    }

    const data: unknown = await response.json();
    if (!isExplainResponse(data)) {
      throw new Error('Explanation response was not in the expected shape');
    }
    const { explanation } = data;
    if (!isGrounded(explanation, request.facts)) {
      throw new Error('Explanation failed the grounding check (cited a number not present in the input facts)');
    }

    this.cache.set(cacheKey, explanation);
    return explanation;
  }
}
