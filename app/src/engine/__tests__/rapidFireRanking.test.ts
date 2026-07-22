import { computeFatigueAdjustedWeights, SmoothWeightedRoundRobin } from '../rapidFireRanking';
import type { WeightedCandidate } from '../rapidFireRanking';
import type { Recipe } from '../../providers/RecipeProvider';

function recipe(id: string): Recipe {
  return {
    id,
    name: id,
    mealType: 'dinner',
    description: '',
    servings: 1,
    ingredients: [],
    instructions: [],
    profile: {} as Recipe['profile'],
    dietaryPatterns: [],
    allergens: [],
    timeBand: '15_to_30',
    equipment: [],
  };
}

describe('computeFatigueAdjustedWeights', () => {
  it('assigns rank-derived base weight (top candidate highest) when nothing was recently used', () => {
    const candidates = [recipe('a'), recipe('b'), recipe('c')];

    const weighted = computeFatigueAdjustedWeights(candidates, []);

    expect(weighted).toEqual([
      { recipe: candidates[0], weight: 3 },
      { recipe: candidates[1], weight: 2 },
      { recipe: candidates[2], weight: 1 },
    ]);
  });

  it('divides base weight by (1 + recentUsageCount)', () => {
    const candidates = [recipe('a'), recipe('b')];

    const weighted = computeFatigueAdjustedWeights(candidates, ['a', 'a', 'a']);

    expect(weighted[0]).toEqual({ recipe: candidates[0], weight: 2 / 4 });
    expect(weighted[1]).toEqual({ recipe: candidates[1], weight: 1 / 1 });
  });

  it('never fully excludes a heavily-used recipe — weight shrinks but stays positive', () => {
    const candidates = [recipe('a')];

    const weighted = computeFatigueAdjustedWeights(candidates, ['a', 'a', 'a', 'a', 'a', 'a', 'a', 'a', 'a', 'a']);

    expect(weighted[0].weight).toBeGreaterThan(0);
    expect(weighted[0].weight).toBeCloseTo(1 / 11);
  });

  it('counts usages per recipe id independently', () => {
    const candidates = [recipe('a'), recipe('b')];

    const weighted = computeFatigueAdjustedWeights(candidates, ['b', 'b']);

    expect(weighted[0].weight).toEqual(2); // 'a' untouched
    expect(weighted[1].weight).toEqual(1 / 3); // 'b' used twice: base 1 / (1+2)
  });
});

function weighted(id: string, weight: number): WeightedCandidate {
  return { recipe: recipe(id), weight };
}

describe('SmoothWeightedRoundRobin', () => {
  it('returns null with no candidates', () => {
    const swrr = new SmoothWeightedRoundRobin([]);
    expect(swrr.next()).toBeNull();
  });

  it('always returns the same single candidate when only one exists — repeat is correct, not a bug', () => {
    const swrr = new SmoothWeightedRoundRobin([weighted('only', 5)]);
    const picks = Array.from({ length: 5 }, () => swrr.next()?.id);
    expect(picks).toEqual(['only', 'only', 'only', 'only', 'only']);
  });

  it('never picks the same candidate twice in a row when 2+ comparable-weight candidates exist', () => {
    const swrr = new SmoothWeightedRoundRobin([weighted('a', 3), weighted('b', 2), weighted('c', 1)]);
    const picks = Array.from({ length: 30 }, () => swrr.next()?.id);

    for (let i = 1; i < picks.length; i++) {
      expect(picks[i]).not.toEqual(picks[i - 1]);
    }
  });

  it('is proportional to weight over a full cycle — integer weights get picked exactly `weight` times per totalWeight calls', () => {
    const swrr = new SmoothWeightedRoundRobin([weighted('a', 3), weighted('b', 2), weighted('c', 1)]);
    const picks = Array.from({ length: 6 }, () => swrr.next()?.id);

    const counts = picks.reduce<Record<string, number>>((acc, id) => {
      acc[id as string] = (acc[id as string] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts).toEqual({ a: 3, b: 2, c: 1 });
  });

  it('is fully deterministic — identical inputs produce identical sequences', () => {
    const candidates = [weighted('a', 3), weighted('b', 2), weighted('c', 1)];
    const swrr1 = new SmoothWeightedRoundRobin(candidates);
    const swrr2 = new SmoothWeightedRoundRobin(candidates);

    const picks1 = Array.from({ length: 10 }, () => swrr1.next()?.id);
    const picks2 = Array.from({ length: 10 }, () => swrr2.next()?.id);

    expect(picks1).toEqual(picks2);
  });
});
