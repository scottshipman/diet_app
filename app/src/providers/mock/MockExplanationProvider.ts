import type { ExplanationProvider, ExplanationRequest } from '../ExplanationProvider';

/**
 * Canned-but-fact-referencing explanations — no network call, usable
 * before/without Bedrock. Per the Phase 7 AC, this must reference the
 * specific input facts rather than generic text, so it mirrors the same
 * "worst flagged rule first" logic engine/recap.ts already established for
 * the Tracker's placeholder recap, generalized to also cover Recipe Detail.
 */
export class MockExplanationProvider implements ExplanationProvider {
  async explain(request: ExplanationRequest): Promise<string> {
    if (request.facts.length === 0) {
      return request.kind === 'recipe_fit'
        ? 'Add your conditions in Settings to see a personalized explanation here.'
        : 'Add your conditions in Settings, and log a meal, to see a personalized recap here.';
    }

    const conflict = request.facts.find((f) => f.status === 'conflict');
    const caution = request.facts.find((f) => f.status === 'caution');
    const flagged = conflict ?? caution;

    if (flagged) {
      const hedge = flagged.evidenceStrength === 'weak' ? 'Some evidence suggests this ' : 'This ';
      const verb = flagged.status === 'conflict' ? 'goes over' : 'is approaching';
      return `${hedge}${verb} your ${flagged.label} limit: ${flagged.detail}.`;
    }

    return request.kind === 'recipe_fit'
      ? 'This fits within all your active conditions’ thresholds.'
      : `You're within every active condition's thresholds ${request.periodLabel ?? 'right now'}.`;
  }
}
