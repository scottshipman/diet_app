import type { Recipe } from '../providers/RecipeProvider';

export interface WeightedCandidate {
  recipe: Recipe;
  weight: number;
}

/**
 * "Plan my week" rapid-fire mode's ranking input (Phase 12) — deliberately
 * zero-LLM/zero-Bedrock-call, per the owner's explicit cost-minimization
 * decision (the existing per-slot suggestion sheet remains the path to
 * LLM-narrated suggestions).
 *
 * `rankedCandidates` is expected to already be through
 * `filterCandidateRecipes` + `rankFavoritesFirst` (condition-fit filtered,
 * favorited-first). Base weight is derived purely from that existing rank
 * position — the top candidate gets the highest weight (`N`), the last
 * gets `1` — no new scoring model invented.
 *
 * To prevent a single favorited/top-ranked recipe from snowballing across
 * repeated "Plan my week" runs over multiple weeks, base weight is
 * further divided by how many times that recipe was actually planned
 * recently: `effectiveWeight = baseWeight / (1 + recentUsageCount)`. A
 * recipe used 3 times in the lookback window gets a quarter of its normal
 * weight; one never used recently keeps full weight. Nothing is ever
 * excluded outright — an especially well-suited recipe stays eligible,
 * just deprioritized. `recentRecipeIds` is a flat list (one entry per
 * historical occurrence, from `data/plannedMeals.ts`'s
 * `getPlannedMealsSince`) so a recipe used multiple times counts multiple
 * times.
 */
export function computeFatigueAdjustedWeights(
  rankedCandidates: Recipe[],
  recentRecipeIds: string[],
): WeightedCandidate[] {
  const usageCounts = new Map<string, number>();
  for (const id of recentRecipeIds) {
    usageCounts.set(id, (usageCounts.get(id) ?? 0) + 1);
  }

  const n = rankedCandidates.length;
  return rankedCandidates.map((recipe, index) => {
    const baseWeight = n - index;
    const usageCount = usageCounts.get(recipe.id) ?? 0;
    return { recipe, weight: baseWeight / (1 + usageCount) };
  });
}

/**
 * Deterministic Smooth Weighted Round-Robin (the same core algorithm
 * nginx uses for weighted upstream balancing) — picks the next candidate
 * on each `.next()` call, favoring higher-weight candidates
 * proportionally, while guaranteeing no two *consecutive* picks are the
 * same candidate unless there is only one eligible candidate at all (a
 * repeat is then unavoidable and correct, not a bug).
 *
 * Base algorithm: each call adds every candidate's own weight to a
 * running "current weight" tally, then picks whichever candidate now has
 * the highest tally and subtracts the total weight sum from that
 * winner's tally. Textbook smooth weighted round-robin stops there — but
 * with exact-integer weights that produce a perfectly periodic cycle
 * (the state returns to all-zero after `totalWeight` calls), the
 * candidate most likely to be picked both first and last in a cycle can
 * end up selected twice in a row right at the cycle seam. Since this
 * app's explicit requirement is "never back-to-back, not just usually,"
 * the immediately-previous winner is additionally excluded from
 * consideration on every call (falling back to the unrestricted
 * algorithm only when a single candidate is all that's left) —
 * unconditionally guarantees no consecutive repeat for 2+ candidates,
 * with only a small, deliberate departure from strict weight
 * proportionality right after a repeat would otherwise have occurred.
 *
 * No randomness anywhere — identical inputs always produce the identical
 * sequence. State is per-instance, scoped to a single "Plan my week" run
 * (one instance per meal type) — never persisted, so a fresh run always
 * starts from a clean slate (long-term variety instead comes from the
 * fatigue-adjusted weights above, not from carrying SWRR state across
 * runs).
 */
export class SmoothWeightedRoundRobin {
  private readonly candidates: WeightedCandidate[];
  private readonly totalWeight: number;
  private readonly currentWeights: number[];
  private lastPickedIndex: number | null = null;

  constructor(candidates: WeightedCandidate[]) {
    this.candidates = candidates;
    this.totalWeight = candidates.reduce((sum, c) => sum + c.weight, 0);
    this.currentWeights = candidates.map(() => 0);
  }

  next(): Recipe | null {
    if (this.candidates.length === 0) {
      return null;
    }

    for (let i = 0; i < this.candidates.length; i++) {
      this.currentWeights[i] += this.candidates[i].weight;
    }

    const winnerIndex = this.pickWinnerIndex();
    this.currentWeights[winnerIndex] -= this.totalWeight;
    this.lastPickedIndex = winnerIndex;
    return this.candidates[winnerIndex].recipe;
  }

  private pickWinnerIndex(): number {
    let winnerIndex = -1;
    let winnerTally = -Infinity;
    for (let i = 0; i < this.candidates.length; i++) {
      if (i === this.lastPickedIndex && this.candidates.length > 1) {
        continue;
      }
      if (this.currentWeights[i] > winnerTally) {
        winnerTally = this.currentWeights[i];
        winnerIndex = i;
      }
    }
    return winnerIndex;
  }
}
