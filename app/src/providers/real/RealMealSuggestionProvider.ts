import { isRecipeSelectionGrounded } from '../../engine/recipeGroundingCheck';
import type { MealSuggestionPick, MealSuggestionProvider, MealSuggestionRequest } from '../MealSuggestionProvider';
import { signedPost } from './signedFetch';
import { isSuggestResponse } from './validateResponse';

/**
 * Real Bedrock-backed implementation (Phase 8) — calls the Phase 6
 * backend's /suggest route via a Cognito-signed request. Same two-layer
 * safety posture as `RealExplanationProvider`, adapted to recipe identity
 * instead of numeric claims:
 *  1. The backend's Bedrock Guardrail blocks diagnostic/treatment and
 *     symptom-causal-claim content server-side (same guardrail Phase 6/7
 *     already wired up).
 *  2. `isRecipeSelectionGrounded` (client-side) rejects any response
 *     naming a recipe id outside the exact candidate list this request
 *     sent — the direct enforcement of this phase's "never a fabricated
 *     recipe" acceptance criterion.
 *
 * Unlike `RealExplanationProvider`, this is deliberately NOT cached and
 * has no silent per-request fallback content of its own — per the owner's
 * "single-turn" decision there's no prior narration to fall back to. The
 * caller (`MealSuggestionChatScreen`) is responsible for falling back to
 * the plain pre-filtered candidate list on any thrown error, the Phase 8
 * equivalent of Phase 7's "never a blank or broken-looking screen."
 */
export class RealMealSuggestionProvider implements MealSuggestionProvider {
  async suggest(request: MealSuggestionRequest): Promise<MealSuggestionPick[]> {
    const response = await signedPost('/suggest', request);
    if (!response.ok) {
      throw new Error(`Suggestion request failed: ${response.status}`);
    }

    const data: unknown = await response.json();
    if (!isSuggestResponse(data)) {
      throw new Error('Suggestion response was not in the expected shape');
    }
    const { picks } = data;
    const candidateIds = request.candidates.map((c) => c.id);
    if (!isRecipeSelectionGrounded(picks.map((p) => p.recipeId), candidateIds)) {
      throw new Error('Suggestion response named a recipe outside the pre-filtered candidate list');
    }

    return picks;
  }
}
