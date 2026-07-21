import type { MealSuggestionPick, MealSuggestionProvider, MealSuggestionRequest } from '../MealSuggestionProvider';

/**
 * No-network stand-in — simple keyword overlap between the free-text query
 * and each candidate's name/description, picking up to 3 matches (or the
 * first 3 candidates if nothing matches a keyword, so a query never comes
 * back empty when candidates exist). Reasons are generic but still
 * reference the candidate's own facts, per the same "reference the actual
 * input, not generic text" bar Phase 7's `MockExplanationProvider` holds
 * itself to.
 */
export class MockMealSuggestionProvider implements MealSuggestionProvider {
  async suggest(request: MealSuggestionRequest): Promise<MealSuggestionPick[]> {
    const { query, candidates } = request;
    if (candidates.length === 0) {
      return [];
    }

    const queryWords = query
      .toLowerCase()
      .split(/\W+/)
      .filter((word) => word.length > 2);

    const scored = candidates.map((candidate) => {
      const haystack = `${candidate.name} ${candidate.description}`.toLowerCase();
      const score = queryWords.filter((word) => haystack.includes(word)).length;
      return { candidate, score };
    });

    const matched = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
    const picks = (matched.length > 0 ? matched : scored).slice(0, 3);

    return picks.map(({ candidate }) => ({
      recipeId: candidate.id,
      reason:
        candidate.facts.length > 0
          ? `${candidate.name} — ${candidate.facts[0].detail}.`
          : `${candidate.name} matches what you're looking for.`,
    }));
  }
}
